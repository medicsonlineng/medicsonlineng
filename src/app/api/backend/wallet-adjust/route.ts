import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import {
  assertRecordTenantAccess,
  hasPermission,
  isBackendStaff,
  resolveTenantScope,
} from "@/lib/rbac";
import { creditWallet, debitWallet, getOrCreateWallet } from "@/lib/payments";
import { dispatchNotification } from "@/lib/notifications";
import { User, WalletHistory } from "@/models";

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session || !isBackendStaff(session) || !hasPermission(session, ["view_customer", "edit_customer"])) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }
  const userId = Number(request.nextUrl.searchParams.get("user_id") || 0);
  if (!userId) return NextResponse.json({ status: false, message: "Missing user_id" }, { status: 400 });

  await connectDB();
  const scope = await resolveTenantScope(session);
  const targetUser = await User.findOne({ id: userId, deleted_at: null }).lean<Record<string, unknown>>();
  if (!targetUser || !(await assertRecordTenantAccess("customers", targetUser, scope, session))) {
    return NextResponse.json({ status: false, message: "Forbidden: patient outside tenant scope." }, { status: 403 });
  }
  const [wallet, history] = await Promise.all([
    getOrCreateWallet(userId),
    WalletHistory.find({ user_id: userId }).sort({ id: -1 }).limit(30).lean<Array<Record<string, unknown>>>(),
  ]);
  return NextResponse.json({ status: true, balance: wallet.amount, history });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session || !isBackendStaff(session) || !hasPermission(session, "edit_customer")) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }
  await connectDB();
  const scope = await resolveTenantScope(session);
  const body = await request.json();
  const userId = Number(body.user_id || 0);
  const amount = Number(body.amount || 0);
  const mode = String(body.mode || body.type || "credit");
  const note = String(body.note || "").trim();

  if (!userId || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ status: false, message: "Valid patient ID and positive amount required." }, { status: 422 });
  }
  const targetUser = await User.findOne({ id: userId, deleted_at: null }).lean<Record<string, unknown>>();
  if (!targetUser || !(await assertRecordTenantAccess("customers", targetUser, scope, session))) {
    return NextResponse.json({ status: false, message: "Forbidden: patient outside tenant scope." }, { status: 403 });
  }

  if (mode === "debit") {
    const res = await debitWallet({
      userId,
      amount,
      activityType: "wallet_deduction",
      activityMessage: note || `Admin wallet deduction by ${session.full_name}`,
    });
    if (!res.ok) {
      return NextResponse.json({ status: false, message: res.message || "Insufficient wallet balance." }, { status: 422 });
    }
    return NextResponse.json({ status: true, balance: res.balance, message: "Wallet debited." });
  }

  const newBalance = await creditWallet({
    userId,
    amount,
    activityType: "wallet_topup",
    activityMessage: note || `Wallet credited by ${session.full_name}`,
  });

  await dispatchNotification({
    type: "wallet_refund",
    recipientUserIds: [userId],
    variables: {
      user_id: userId,
      refund_amount: amount,
      notification_msg: `₦${amount.toLocaleString("en-NG", { minimumFractionDigits: 2 })} credited to your MedicsOnline wallet.`,
    },
  });

  return NextResponse.json({ status: true, balance: newBalance, message: "Wallet credited successfully." });
}
