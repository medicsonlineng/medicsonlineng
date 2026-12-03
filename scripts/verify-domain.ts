import assert from "node:assert/strict";
import crypto from "node:crypto";
import * as OTPAuth from "otpauth";
import {
  calculateDoctorBookingCharges,
  calculateMoneyOutCharges,
  verifyPerfectMoneyV2Hash,
  verifyRazorpaySignature,
} from "../src/lib/payments/index";
import {
  generateTwoFactorSecret,
  verifyTwoFactorCode,
} from "../src/lib/auth/helpers";

// 1. Doctor booking charge math (fees=500, fixed=2, percent=1 => charge=7, payable=507)
const c1 = calculateDoctorBookingCharges(500, {
  fixed_charge: 2,
  percent_charge: 1,
});
assert.equal(c1.price, 500);
assert.equal(c1.totalCharge, 7);
assert.equal(c1.payablePrice, 507);

// 2. Money-out withdrawal charge math (100 USD -> INR rate 80, fixed 80 INR, percent 3%)
const m1 = calculateMoneyOutCharges({
  amount: 100,
  walletCurrencyRate: 1,
  gatewayCurrency: {
    rate: 80,
    fixed_charge: 80,
    percent_charge: 3,
    min_limit: 80,
    max_limit: 80000,
  },
});
assert.equal(m1.exchangeRate, 80);
assert.equal(m1.totalCharge, 4);
assert.equal(m1.totalPayable, 104);
assert.equal(m1.willGet, 8000);
assert.equal(m1.minLimit, 1);
assert.equal(m1.maxLimit, 1000);

// 3. Razorpay HMAC-SHA256 verification
const sig = crypto
  .createHmac("sha256", "secret123")
  .update("order_1|pay_2")
  .digest("hex");
assert.equal(verifyRazorpaySignature("order_1", "pay_2", "secret123", sig), true);
assert.equal(verifyRazorpaySignature("order_1", "pay_2", "secret123", "bad"), false);

// 4. Perfect Money V2_HASH verification
const altHash = crypto
  .createHash("md5")
  .update("pass")
  .digest("hex")
  .toUpperCase();
const v2 = crypto
  .createHash("md5")
  .update(`PID:U123:50.00:USD:999:U999:${altHash}:1700000000`)
  .digest("hex")
  .toUpperCase();
assert.equal(
  verifyPerfectMoneyV2Hash({
    paymentId: "PID",
    payeeAccount: "U123",
    paymentAmount: "50.00",
    paymentUnits: "USD",
    paymentBatchNum: "999",
    payerAccount: "U999",
    passphrase: "pass",
    timestampGmt: "1700000000",
    receivedHash: v2,
  }),
  true
);

// 5. Google 2FA TOTP generation & verification
const sec = generateTwoFactorSecret();
const code = new OTPAuth.TOTP({
  algorithm: "SHA1",
  digits: 6,
  period: 30,
  secret: OTPAuth.Secret.fromBase32(sec),
}).generate();
assert.equal(verifyTwoFactorCode(sec, code), true);

console.log("ALL 5 DOMAIN MATH, CRYPTO & 2FA ASSERTIONS PASSED!");
process.exit(0);
