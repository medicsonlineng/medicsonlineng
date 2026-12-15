import { NextRequest, NextResponse } from "next/server";
import * as OTPAuth from "otpauth";
import { connectDB } from "@/lib/db";
import {
  Clinic,
  Commission,
  Doctor,
  DoctorClinicMapping,
  EmployeeCommission,
  Role,
  ModelHasRole,
  SystemServiceCategory as SysSpecModel,
  User,
  UserProfile,
  Wallet,
  createWithAutoId,
} from "@/models";
import { ensureDefaultClinicSessions, ensureDefaultDoctorSessions, slugify } from "@/lib/crud-hooks";
import { hashPassword, signSessionToken, setSessionCookie, hydrateAuthUser } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { dispatchNotification } from "@/lib/notifications";
import { BRAND_NAME, isMultiVendor, resolveEmailBaseUrl, resolveRequestOrigin } from "@/lib/settings";
import { sanitizeRedirectPath } from "@/lib/redirect";

const ALLOWED_SIGNUP_ROLES = ["user", "vendor", "doctor", "pharma"] as const;
type SignupRole = (typeof ALLOWED_SIGNUP_ROLES)[number];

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
    const rawType = String(body.user_type || "user").toLowerCase();
    const userType: SignupRole = ALLOWED_SIGNUP_ROLES.includes(rawType as SignupRole)
      ? (rawType as SignupRole)
      : "user";
    const clinicId = Number(body.clinic_id || 0);

    if (userType === "vendor" && !(await isMultiVendor())) {
      return NextResponse.json(
        { status: false, message: "Clinic Partner registration is currently disabled by administrator." },
        { status: 403 }
      );
    }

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

    const rxEmail = new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    const existsEmail = await User.findOne({ email: rxEmail, deleted_at: null }).lean();
    if (existsEmail) {
      return NextResponse.json(
        { status: false, message: "This email is already registered." },
        { status: 422 }
      );
    }

    if (mobile) {
      const rxMobile = new RegExp(`^${mobile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
      const existsMobile = await User.findOne({ mobile: rxMobile, deleted_at: null }).lean();
      if (existsMobile) {
        return NextResponse.json(
          { status: false, message: "This phone number is already registered." },
          { status: 422 }
        );
      }
    }

    if ((userType === "doctor" || userType === "pharma") && !clinicId) {
      return NextResponse.json(
        { status: false, message: "Please select the hospital/clinic you belong to." },
        { status: 422 }
      );
    }

    const clinicDoc = clinicId
      ? await Clinic.findOne({ id: clinicId, deleted_at: null }).lean<{ id: number; name?: string; vendor_id?: number }>()
      : null;

    if ((userType === "doctor" || userType === "pharma") && !clinicDoc) {
      return NextResponse.json(
        { status: false, message: "Selected clinic was not found." },
        { status: 422 }
      );
    }

    const isPatient = userType === "user";
    const hashedPassword = await hashPassword(password);
    const totpSecret = new OTPAuth.Secret({ size: 20 }).base32;

    const created = await createWithAutoId(User, "users", {
      username: email.split("@")[0],
      first_name: firstName,
      last_name: lastName,
      email,
      mobile: mobile || null,
      gender,
      date_of_birth: dob,
      address: body.address ? String(body.address) : null,
      password: hashedPassword,
      user_type: userType,
      clinic_id: userType === "pharma" ? clinicId : null,
      vendor_id: clinicDoc?.vendor_id || null,
      status: 1,
      is_banned: 0,
      is_google_authentication: 0,
      google2fa_secret: totpSecret,
      email_verified_at: isPatient ? new Date() : null,
    });

    const userId = Number(created.id);
    const roleDoc = await Role.findOne({ name: userType }).lean<{ id: number }>();
    if (roleDoc) {
      await ModelHasRole.create({
        role_id: Number(roleDoc.id),
        model_type: "App\\Models\\User",
        model_id: userId,
      });
    }

    let createdClinicId = 0;
    const optionalClinicName = String(body.clinic_name || "").trim();

    if (isPatient) {
      await createWithAutoId(Wallet, "wallets", {
        title: `${firstName} ${lastName}`,
        user_id: userId,
        amount: 0,
        status: 1,
      });
    } else if (userType === "doctor") {
      await createWithAutoId(UserProfile, "user_profiles", {
        user_id: userId,
        address: String(body.address || ""),
        date_of_birth: dob,
      });
      await createWithAutoId(Doctor, "doctors", {
        doctor_id: userId,
        vendor_id: Number(clinicDoc?.vendor_id || 1),
        experience: String(body.experience || ""),
        Description: String(body.description || ""),
        status: 1,
      });
      await createWithAutoId(DoctorClinicMapping, "doctor_clinic_mapping", {
        doctor_id: userId,
        clinic_id: clinicId,
      });
      await ensureDefaultDoctorSessions(userId, clinicId, userId);
      const docComm = await Commission.findOne({ deleted_at: null, type: { $in: ["doctor_commission", "doctor", "service"] } }).sort({ id: 1 }).lean<{ id: number }>();
      if (docComm?.id) {
        await createWithAutoId(EmployeeCommission, "employee_commissions", {
          employee_id: userId,
          commission_id: Number(docComm.id),
          created_by: userId,
        });
      }
    } else if (userType === "pharma") {
      const pharmaComm = await Commission.findOne({ deleted_at: null, type: { $in: ["pharma_commission", "pharma", "medicine", "service"] } }).sort({ id: 1 }).lean<{ id: number }>();
      if (pharmaComm?.id) {
        await createWithAutoId(EmployeeCommission, "employee_commissions", {
          employee_id: userId,
          commission_id: Number(pharmaComm.id),
          created_by: userId,
        });
      }
      await dispatchNotification({
        type: "add_pharma",
        recipientUserIds: [userId],
        variables: { id: userId, name: `${firstName} ${lastName}` },
      });
    } else if (userType === "vendor") {
      // Clinic Admins (vendors) register their clinic in Pending Approval state (status: 0) alongside unverified partner status
      if (optionalClinicName) {
        const specIdRaw = Number(body.clinic_specialty_id || 0);
        const specInput = String(body.clinic_specialty || "").trim();
        let specId: number | null = specIdRaw > 0 ? specIdRaw : null;
        if (!specId && specInput) {
          const specDoc = await SysSpecModel.findOne({
            name: new RegExp(`^${specInput.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"),
          }).lean<{ id: number }>();
          specId = specDoc?.id ? Number(specDoc.id) : null;
        }
        const createdClinic = await createWithAutoId(Clinic, "clinic", {
          name: optionalClinicName,
          slug: slugify(optionalClinicName),
          system_service_category: specId,
          email: String(body.clinic_email || email).trim().toLowerCase(),
          contact_number: String(body.clinic_contact_number || mobile || "").trim(),
          address: String(body.clinic_address || body.address || "Nigeria"),
          country: body.clinic_country ? Number(body.clinic_country) : null,
          state: body.clinic_state ? Number(body.clinic_state) : null,
          city: body.clinic_city ? Number(body.clinic_city) : null,
          pincode: body.clinic_pincode ? String(body.clinic_pincode).trim() : "",
          file_url: "/img/default.webp",
          time_slot: 15,
          vendor_id: userId,
          status: 0, // Pending admin approval alongside partner verification
          created_by: userId,
        });
        createdClinicId = Number(createdClinic.id);
        await ensureDefaultClinicSessions(createdClinicId, userId);
        await User.updateOne({ id: userId }, { $set: { clinic_id: createdClinicId } });
      }
    }

    const appBaseUrl = resolveEmailBaseUrl(request);
    if (isPatient) {
      const loginUrl = `${appBaseUrl}/login`;
      await sendMail({
        to: email,
        baseUrl: appBaseUrl,
        subject: `Welcome to ${BRAND_NAME}!`,
        html: `<p>Hello <strong>${firstName} ${lastName}</strong>,</p>
          <p>Welcome to <strong>${BRAND_NAME}</strong>! Your patient account is active and ready to book hospital or video consultations across Nigeria.</p>
          <p style="margin:18px 0;"><a href="${loginUrl}" style="display:inline-block;padding:10px 20px;background:#5670CC;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Sign In to ${BRAND_NAME}</a></p>
          <p style="font-size:13px;color:#555;">Portal link: <a href="${loginUrl}" style="color:#5670CC;">${loginUrl}</a></p>`,
      }).catch(() => undefined);

      const hydrated = await hydrateAuthUser(userId);
      const token = await signSessionToken({ uid: userId, role: "user", kind: "user" }, "30d");
      const safeRedirect = sanitizeRedirectPath(
        body.redirect_to,
        "/",
        resolveRequestOrigin(request)
      );

      const response = NextResponse.json(
        {
          status: true,
          pending_verification: false,
          user: hydrated,
          redirect: safeRedirect,
          message: "Registration successful.",
        },
        { status: 201 }
      );
      setSessionCookie(response, token, true);
      return response;
    }

    // Partner / Staff onboarding: await administrator verification before staff login
    const admins = await User.find({ user_type: "admin", deleted_at: null })
      .select({ id: 1 })
      .lean<Array<{ id: number }>>();
    await dispatchNotification({
      type: "clinic_registered",
      includeTemplateRoles: true,
      variables: {
        id: createdClinicId || userId,
        clinic_id: createdClinicId || undefined,
        clinic_name:
          userType === "vendor"
            ? optionalClinicName || `${firstName} ${lastName}`
            : `${firstName} ${lastName} (${userType})`,
        vendor_id: userId,
        vendor_name: `${firstName} ${lastName}`,
        vendor_email: email,
      },
    });
    const staffPortalUrl = `${appBaseUrl}/admin/login`;
    await sendMail({
      to: email,
      baseUrl: appBaseUrl,
      subject: `${BRAND_NAME} Partner Application Received — Pending Approval`,
      html: `<p>Hello <strong>${firstName} ${lastName}</strong>,</p>
        <p>Your <strong>${userType}</strong> registration on <strong>${BRAND_NAME}</strong> has been received and is pending administrator verification.</p>
        <p>Once an administrator approves your account, you can sign in via the staff portal:</p>
        <p style="margin:18px 0;"><a href="${staffPortalUrl}" style="display:inline-block;padding:10px 20px;background:#5670CC;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:600;">Open Staff & Clinic Portal</a></p>
        <p style="font-size:13px;color:#555;">Staff portal link: <a href="${staffPortalUrl}" style="color:#5670CC;">${staffPortalUrl}</a></p>`,
    }).catch(() => undefined);

    return NextResponse.json(
      {
        status: true,
        pending_verification: true,
        user_type: userType,
        redirect: "/admin/login",
        message: "Partner registration submitted! Your account is pending administrator verification before staff login.",
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[Auth Register]", err);
    return NextResponse.json({ status: false, message: "Registration failed." }, { status: 500 });
  }
}
