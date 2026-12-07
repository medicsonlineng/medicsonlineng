import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { User, PasswordReset } from "@/models";
import { sendMail } from "@/lib/mail";
import { BRAND_NAME } from "@/lib/settings";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const { email, portal } = await request.json();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!cleanEmail) {
      return NextResponse.json({ status: false, message: "Email is required." }, { status: 422 });
    }

    const user = await User.findOne({
      email: new RegExp(`^${cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
      deleted_at: null,
    }).lean<Record<string, unknown>>();

    if (!user) {
      return NextResponse.json(
        { status: false, message: "No user found with this email address." },
        { status: 404 }
      );
    }

    const token = crypto.randomBytes(32).toString("hex");
    await PasswordReset.deleteMany({ email: cleanEmail });
    await PasswordReset.create({
      email: cleanEmail,
      token,
      created_at: new Date(),
    });

    const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
    const resetPath = portal === "admin" ? `/admin/reset-password/${token}` : `/reset-password/${token}`;
    const resetUrl = `${baseUrl}${resetPath}?email=${encodeURIComponent(cleanEmail)}`;

    await sendMail({
      to: cleanEmail,
      subject: `Reset Your ${BRAND_NAME} Password`,
      html: `<p>Hello ${user.first_name || "there"},</p><p>Click the button below to reset your password for <strong>${BRAND_NAME}</strong>:</p><p><a href="${resetUrl}" style="display:inline-block;padding:10px 22px;background:#5670CC;color:#fff;text-decoration:none;border-radius:6px;">Reset Password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
    });

    return NextResponse.json({
      status: true,
      message: "We have emailed your password reset link.",
    });
  } catch (err) {
    console.error("[Forgot Password]", err);
    return NextResponse.json({ status: false, message: "Unable to send reset link." }, { status: 500 });
  }
}
