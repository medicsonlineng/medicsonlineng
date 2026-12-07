import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { User, Role, ModelHasRole, Wallet, createWithAutoId } from "@/models";
import { hashPassword, signSessionToken, setSessionCookie, hydrateAuthUser } from "@/lib/auth";
import { dispatchNotification } from "@/lib/notifications";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const firstName = String(body.first_name || "").trim();
    const lastName = String(body.last_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const mobile = String(body.mobile || body.contact_number || "").trim();
    const password = String(body.password || "");
    const gender = String(body.gender || "male");
    const dob = body.date_of_birth ? String(body.date_of_birth) : null;

    if (!firstName || !lastName || !email || !password) {
      return NextResponse.json(
        { status: false, message: "First name, last name, email, and password are required." },
        { status: 422 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { status: false, message: "Password must be at least 8 characters." },
        { status: 422 }
      );
    }

    const exists = await User.findOne({
      email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
    }).lean();
    if (exists) {
      return NextResponse.json(
        { status: false, message: "This email is already registered." },
        { status: 422 }
      );
    }

    const hashedPassword = await hashPassword(password);
    const created = await createWithAutoId(User, "users", {
      username: email.split("@")[0],
      first_name: firstName,
      last_name: lastName,
      email,
      mobile: mobile || null,
      gender,
      date_of_birth: dob,
      password: hashedPassword,
      user_type: "user",
      status: 1,
      is_banned: 0,
      is_google_authentication: 0,
      email_verified_at: new Date(),
    });

    const userId = Number(created.id);
    const userRole = await Role.findOne({ name: "user" }).lean<{ id: number }>();
    if (userRole) {
      await ModelHasRole.create({
        role_id: Number(userRole.id),
        model_type: "App\\Models\\User",
        model_id: userId,
      });
    }

    await createWithAutoId(Wallet, "wallets", {
      title: `${firstName} ${lastName}`,
      user_id: userId,
      amount: 0,
      status: 1,
    });

    const hydrated = await hydrateAuthUser(userId);
    const token = await signSessionToken({ uid: userId, role: "user", kind: "user" }, "30d");

    await dispatchNotification({
      type: "resend_user_credentials",
      recipientUserIds: [userId],
      variables: {
        user_id: userId,
        user_name: `${firstName} ${lastName}`,
        user_email: email,
      },
    });

    const response = NextResponse.json(
      { status: true, user: hydrated, redirect: "/", message: "Registration successful." },
      { status: 201 }
    );
    setSessionCookie(response, token, true);
    return response;
  } catch (err) {
    console.error("[Auth Register]", err);
    return NextResponse.json({ status: false, message: "Registration failed." }, { status: 500 });
  }
}
