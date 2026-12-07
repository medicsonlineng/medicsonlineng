import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User, PasswordReset } from "@/models";
import { hashPassword } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const { token, email, password } = await request.json();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanToken = String(token || "").trim();
    const cleanPass = String(password || "");

    if (!cleanToken || !cleanEmail || cleanPass.length < 8) {
      return NextResponse.json(
        { status: false, message: "Valid token, email, and password (min 8 chars) are required." },
        { status: 422 }
      );
    }

    const record = await PasswordReset.findOne({ email: cleanEmail, token: cleanToken }).lean();
    if (!record) {
      return NextResponse.json(
        { status: false, message: "This password reset token is invalid or expired." },
        { status: 400 }
      );
    }

    const hashed = await hashPassword(cleanPass);
    await User.updateOne(
      { email: new RegExp(`^${cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") },
      { $set: { password: hashed, updated_at: new Date() } }
    );
    await PasswordReset.deleteMany({ email: cleanEmail });

    return NextResponse.json({
      status: true,
      message: "Your password has been reset successfully. You can now sign in.",
    });
  } catch (err) {
    console.error("[Reset Password]", err);
    return NextResponse.json({ status: false, message: "Failed to reset password." }, { status: 500 });
  }
}
