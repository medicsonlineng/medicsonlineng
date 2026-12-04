import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db/mongoose";
import {
  CryptoTransaction,
  DoctorBooking,
  HospitalWallet,
  PaymentGateway,
  ServiceBooking,
  TemporaryData,
  Transaction,
} from "@/lib/models";
import {
  apiError,
  apiSuccess,
  extractClientDevice,
} from "@/lib/auth/helpers";
import {
  finalizeCommissionSettlement,
  finalizeOnlineBooking,
  getCredentialValue,
  verifyPerfectMoneyV2Hash,
  verifyRazorpaySignature,
} from "@/lib/payments";
import { PaymentGatewayConst } from "@/lib/constants";
import { getDefaultCurrency } from "@/lib/data/site-data";

async function parseRequestParams(req: NextRequest): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    out[k] = v;
  });
  if (req.method === "POST") {
    const ct = req.headers.get("content-type") || "";
    if (ct.includes("application/json")) {
      const j = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      for (const [k, v] of Object.entries(j)) out[k] = typeof v === "string" ? v : JSON.stringify(v);
    } else if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
      const fd = await req.formData().catch(() => null);
      if (fd) {
        fd.forEach((v, k) => {
          out[k] = String(v);
        });
      }
    }
  }
  return out;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function resolveTempPayment(token: string) {
  if (!token) return null;
  let rec = await TemporaryData.findOne({ identifier: token });
  if (rec) return rec;
  if (token.length >= 20) {
    rec = await TemporaryData.findOne({
      $or: [
        { "data.response.reference": token },
        { identifier: { $regex: `^${escapeRegex(token)}` } },
      ],
    });
  }
  return rec;
}

async function handlePaymentAction(
  req: NextRequest,
  context: { params: Promise<{ action: string; gateway: string }> }
) {
  const { action, gateway } = await context.params;
  await connectDB();
  const params = await parseRequestParams(req);
  const rawToken =
    params.token ||
    params.tx_ref ||
    params.tran_id ||
    params.PAYMENT_ID ||
    params.order_id ||
    params.reference ||
    params.trxref ||
    "";
  const resolvedTemp = await resolveTempPayment(rawToken);
  const token = resolvedTemp?.identifier || rawToken;
  const isApp = params["r-source"] === "APP";
  let isCommissionSettlement =
    resolvedTemp?.type === PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT;
  const appUrl = (
    req.nextUrl.origin ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://medicsonlineng.vercel.app"
  ).replace(/\/+$/, "");

  const cancelTargetPath = (isCommission: boolean) =>
    isCommission
      ? "/hospitals/cash-settlement?payment=canceled"
      : "/find-doctor?payment=canceled";

  // 1. Cancel handler
  if (action === "cancel") {
    if (token) await TemporaryData.deleteOne({ identifier: token });
    if (isApp) return apiError("Payment canceled.", null, 400);
    return NextResponse.redirect(`${appUrl}${cancelTargetPath(isCommissionSettlement)}`);
  }

  // 2. Paystack dedicated callback verification (/api/payments/paystack/callback)
  if (action === "paystack" && gateway === "callback") {
    const reference = params.reference || params.trxref || "";
    const gwDoc = await PaymentGateway.findOne({ alias: PaymentGatewayConst.PAYSTACK });
    if (!gwDoc) return apiError("Paystack gateway missing.", null, 404);
    const secretKey = getCredentialValue(gwDoc, ["secret_key", "secret-key"]);
    const verifyRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${secretKey}` } }
    );
    const verifyJson = (await verifyRes.json()) as {
      status?: boolean;
      data?: { status?: string };
    };
    if (!verifyJson.status || verifyJson.data?.status !== "success") {
      if (isApp) return apiError("Paystack verification failed.", null, 400);
      return NextResponse.redirect(
        `${appUrl}${isCommissionSettlement ? "/hospitals/cash-settlement?payment=failed" : "/find-doctor?payment=failed"}`
      );
    }
    if (isCommissionSettlement) {
      const { transaction } = await finalizeCommissionSettlement({
        token,
        gatewayResponse: verifyJson as unknown as Record<string, unknown>,
      });
      if (isApp) return apiSuccess("Payment successful!", { transaction });
      return NextResponse.redirect(`${appUrl}/hospitals/cash-settlement?payment=success`);
    }
    const existingCommission =
      !resolvedTemp && token
        ? await Transaction.findOne({
            callback_ref: token,
            type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
          })
        : null;
    if (existingCommission) {
      if (isApp) return apiSuccess("Payment successful!", { transaction: existingCommission });
      return NextResponse.redirect(`${appUrl}/hospitals/cash-settlement?payment=success`);
    }
    const { booking, kind } = await finalizeOnlineBooking({
      token,
      gatewayResponse: verifyJson as unknown as Record<string, unknown>,
      device: extractClientDevice(req),
      creditWalletNow: true,
    });
    if (isApp) return apiSuccess("Payment successful!", { booking });
    const redirectPath =
      kind === "home-service" || kind === "health-package"
        ? "/user/service-booking?payment=success"
        : "/user/my-booking?payment=success";
    return NextResponse.redirect(`${appUrl}${redirectPath}`);
  }

  // 3. Server-to-Server Webhook / IPN (/api/payments/callback/[gateway])
  if (action === "callback") {
    if (gateway === PaymentGatewayConst.TATUM) {
      await CryptoTransaction.create({
        sender_address: params.counterAddress || "",
        receiver_address: params.address || "",
        amount: params.amount || "0",
        asset: params.asset || "",
        block_number: params.blockNumber || "",
        txn_hash: params.txId || "",
        chain: params.chain || "",
        callback_response: JSON.stringify(params),
        status: PaymentGatewayConst.NOT_USED,
      });
      return apiSuccess("Tatum webhook recorded.");
    }

    if (gateway === PaymentGatewayConst.COIN_GATE && params.status === "paid" && token) {
      const existingCommission = await Transaction.findOne({
        callback_ref: token,
        type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
      });
      if (existingCommission) {
        if (existingCommission.status === PaymentGatewayConst.STATUS_PENDING) {
          existingCommission.status = PaymentGatewayConst.STATUS_SUCCESS;
          existingCommission.details = {
            ...(existingCommission.details || {}),
            ipn: params,
          };
          existingCommission.markModified("details");
          await existingCommission.save();
        }
        return apiSuccess("CoinGate IPN processed.");
      }

      if (resolvedTemp?.type === PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT) {
        await finalizeCommissionSettlement({
          token,
          gatewayResponse: params,
          status: PaymentGatewayConst.STATUS_SUCCESS,
        }).catch(() => {});
        return apiSuccess("CoinGate IPN processed.");
      }

      const existing =
        (await DoctorBooking.findOne({ callback_ref: token })) ||
        (await ServiceBooking.findOne({ callback_ref: token }));
      if (existing) {
        const alreadyCredited = Boolean(
          (existing.details as Record<string, unknown> | null)?.wallet_credited
        );
        if (!alreadyCredited && existing.hospital_id) {
          const defCur = await getDefaultCurrency();
          await HospitalWallet.findOneAndUpdate(
            {
              hospital_id: existing.hospital_id,
              ...(defCur._id ? { currency_id: defCur._id } : {}),
            },
            { $inc: { balance: existing.price } },
            { upsert: true }
          );
          existing.details = { ...(existing.details || {}), wallet_credited: true, ipn: params };
          existing.markModified("details");
          await existing.save();
        }
      } else if (resolvedTemp) {
        await finalizeOnlineBooking({
          token,
          gatewayResponse: { ...params, wallet_credited: true },
          creditWalletNow: true,
        }).catch(() => {});
      }
      return apiSuccess("CoinGate IPN processed.");
    }

    if (gateway === PaymentGatewayConst.PERFECT_MONEY) {
      const gwDoc = await PaymentGateway.findOne({ alias: PaymentGatewayConst.PERFECT_MONEY });
      if (gwDoc) {
        const passphrase = getCredentialValue(gwDoc, ["passphrase", "alternate_passphrase"]);
        const ok = verifyPerfectMoneyV2Hash({
          paymentId: params.PAYMENT_ID || "",
          payeeAccount: params.PAYEE_ACCOUNT || "",
          paymentAmount: params.PAYMENT_AMOUNT || "",
          paymentUnits: params.PAYMENT_UNITS || "",
          paymentBatchNum: params.PAYMENT_BATCH_NUM || "",
          payerAccount: params.PAYER_ACCOUNT || "",
          passphrase,
          timestampGmt: params.TIMESTAMPGMT || "",
          receivedHash: params.V2_HASH || "",
        });
        if (ok && token) {
          if (resolvedTemp?.type === PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT) {
            await finalizeCommissionSettlement({
              token,
              gatewayResponse: params,
            });
          } else {
            await finalizeOnlineBooking({
              token,
              gatewayResponse: params,
              creditWalletNow: true,
            });
          }
        }
      }
      return apiSuccess("Perfect Money IPN handled.");
    }

    if (gateway === PaymentGatewayConst.SSLCOMMERZ && params.status === "VALID" && token) {
      if (resolvedTemp?.type === PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT) {
        await finalizeCommissionSettlement({ token, gatewayResponse: params }).catch(() => {});
      } else {
        await finalizeOnlineBooking({ token, gatewayResponse: params, creditWalletNow: true }).catch(() => {});
      }
      return apiSuccess("SSLCommerz IPN handled.");
    }

    return apiSuccess("Webhook acknowledged.");
  }

  // 4. Success redirect return (/api/payments/success/[gateway])
  if (action === "success") {
    try {
      const tempData = resolvedTemp || (await resolveTempPayment(token));
      if (!tempData) {
        const existingCommission = await Transaction.findOne({
          callback_ref: token,
          type: PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT,
        });
        if (existingCommission) {
          if (isApp) return apiSuccess("Payment already confirmed.", { transaction: existingCommission });
          return NextResponse.redirect(`${appUrl}/hospitals/cash-settlement?payment=success`);
        }
        const existingDoc = await DoctorBooking.findOne({ callback_ref: token });
        if (existingDoc) {
          if (isApp) return apiSuccess("Payment already confirmed.", { booking: existingDoc });
          return NextResponse.redirect(`${appUrl}/user/my-booking?payment=success`);
        }
        const existingSrv = await ServiceBooking.findOne({ callback_ref: token });
        if (existingSrv) {
          if (isApp) return apiSuccess("Payment already confirmed.", { booking: existingSrv });
          return NextResponse.redirect(`${appUrl}/user/service-booking?payment=success`);
        }
        throw new Error("Payment session expired.");
      }

      isCommissionSettlement =
        tempData.type === PaymentGatewayConst.TYPECOMMISSIONSETTLEMENT;

      const gwDoc = await PaymentGateway.findOne({ alias: gateway });
      if (!gwDoc) throw new Error("Payment gateway not found.");

      // Gateway-specific return validation
      if (gateway === PaymentGatewayConst.STRIPE) {
        const secretKey = getCredentialValue(gwDoc, ["secret_key", "secret-key"]);
        const sessionId =
          params.session_id ||
          String((tempData.data as Record<string, { id?: string }>)?.response?.id || "");
        if (!secretKey || !sessionId) {
          throw new Error("Stripe session verification failed.");
        }
        const stripeRes = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
          { headers: { Authorization: `Bearer ${secretKey}` } }
        );
        const stripeJson = (await stripeRes.json().catch(() => ({}))) as {
          payment_status?: string;
        };
        if (!stripeRes.ok || stripeJson.payment_status !== "paid") {
          throw new Error("Stripe payment has not been completed.");
        }
      }

      if (gateway === PaymentGatewayConst.FLUTTERWAVE) {
        if (params.status === "cancelled") {
          await TemporaryData.deleteOne({ _id: tempData._id });
          if (isApp) return apiError("Payment cancelled.", null, 400);
          return NextResponse.redirect(`${appUrl}${cancelTargetPath(isCommissionSettlement)}`);
        }
        const secretKey = getCredentialValue(gwDoc, ["secret_key", "secret-key"]);
        const txId = params.transaction_id || "";
        if (!secretKey || !txId) {
          throw new Error("Flutterwave transaction ID missing.");
        }
        const flwRes = await fetch(
          `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(txId)}/verify`,
          { headers: { Authorization: `Bearer ${secretKey}` } }
        );
        const flwJson = (await flwRes.json().catch(() => ({}))) as {
          status?: string;
          data?: { status?: string; tx_ref?: string };
        };
        if (!flwRes.ok || flwJson.status !== "success" || flwJson.data?.status !== "successful") {
          throw new Error("Flutterwave payment verification failed.");
        }
      }

      if (gateway === PaymentGatewayConst.SSLCOMMERZ) {
        if (params.status && params.status !== "VALID" && params.status !== "VALIDATED") {
          throw new Error("SSLCommerz payment was not valid.");
        }
        const storeId = getCredentialValue(gwDoc, ["store_id", "store-id"]);
        const storePass = getCredentialValue(gwDoc, ["store_password", "store-password", "secret_key"]);
        if (params.val_id && storeId && storePass) {
          const base =
            gwDoc.env === PaymentGatewayConst.ENV_PRODUCTION
              ? "https://securepay.sslcommerz.com"
              : "https://sandbox.sslcommerz.com";
          const valRes = await fetch(
            `${base}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(params.val_id)}&store_id=${encodeURIComponent(storeId)}&store_passwd=${encodeURIComponent(storePass)}&format=json`
          );
          const valJson = (await valRes.json().catch(() => ({}))) as { status?: string };
          if (!valRes.ok || (valJson.status !== "VALID" && valJson.status !== "VALIDATED")) {
            throw new Error("SSLCommerz payment validation failed.");
          }
        }
      }

      if (gateway === PaymentGatewayConst.RAZORPAY) {
        const secretKey = getCredentialValue(gwDoc, ["secret_key", "secret-key"]);
        const validSig = verifyRazorpaySignature(
          params.razorpay_order_id || "",
          params.razorpay_payment_id || "",
          secretKey,
          params.razorpay_signature || ""
        );
        if (!validSig) throw new Error("Razorpay signature verification failed.");
      }

      if (gateway === PaymentGatewayConst.PAYPAL) {
        const orderId =
          params.token && params.PayerID
            ? String((tempData.data as Record<string, { order_id?: string }>)?.response?.order_id || "")
            : "";
        if (!orderId) {
          throw new Error("PayPal order reference missing.");
        }
        const clientId = getCredentialValue(gwDoc, ["client_id", "client-id"]);
        const clientSecret = getCredentialValue(gwDoc, ["client_secret", "secret_id", "secret-id"]);
        const base =
          gwDoc.env === PaymentGatewayConst.ENV_PRODUCTION
            ? "https://api-m.paypal.com"
            : "https://api-m.sandbox.paypal.com";
        const authRes = await fetch(`${base}/v1/oauth2/token`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "grant_type=client_credentials",
        });
        const authJson = (await authRes.json().catch(() => ({}))) as { access_token?: string };
        if (!authRes.ok || !authJson.access_token) {
          throw new Error("PayPal authentication failed.");
        }
        const capRes = await fetch(`${base}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${authJson.access_token}`,
            "Content-Type": "application/json",
          },
        });
        const capJson = (await capRes.json().catch(() => ({}))) as { status?: string };
        if (!capRes.ok || capJson.status !== "COMPLETED") {
          throw new Error("PayPal order capture failed.");
        }
      }

      if (isCommissionSettlement) {
        const settleStatus =
          gateway === PaymentGatewayConst.COIN_GATE
            ? PaymentGatewayConst.STATUS_PENDING
            : PaymentGatewayConst.STATUS_SUCCESS;
        const { transaction } = await finalizeCommissionSettlement({
          token,
          gatewayResponse: params,
          status: settleStatus,
        });
        if (isApp) return apiSuccess("Payment completed successfully!", { transaction });
        const statusParam =
          settleStatus === PaymentGatewayConst.STATUS_PENDING ? "pending" : "success";
        return NextResponse.redirect(`${appUrl}/hospitals/cash-settlement?payment=${statusParam}`);
      }

      const creditNow = gateway !== PaymentGatewayConst.COIN_GATE;
      const { booking, kind } = await finalizeOnlineBooking({
        token,
        gatewayResponse: params,
        device: extractClientDevice(req),
        creditWalletNow: creditNow,
      });

      if (isApp) return apiSuccess("Payment completed successfully!", { booking });
      const redirectPath =
        kind === "home-service" || kind === "health-package"
          ? "/user/service-booking?payment=success"
          : "/user/my-booking?payment=success";
      return NextResponse.redirect(`${appUrl}${redirectPath}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Payment verification failed.";
      if (isApp) return apiError(msg, null, 400);
      const errBase = isCommissionSettlement ? "/hospitals/cash-settlement" : "/find-doctor";
      return NextResponse.redirect(`${appUrl}${errBase}?payment=error&msg=${encodeURIComponent(msg)}`);
    }
  }

  return apiError("Unsupported payment action.", null, 404);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ action: string; gateway: string }> }
) {
  return handlePaymentAction(req, context);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ action: string; gateway: string }> }
) {
  return handlePaymentAction(req, context);
}
