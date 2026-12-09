import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { getSessionUser, hashPassword, verifyPassword, clearAuthCache } from "@/lib/auth";
import { isBackendStaff } from "@/lib/rbac";
import { clearModelMedia, syncMediaFromUrl } from "@/lib/media";
import { resolvePublicAssetUrl } from "@/lib/r2";
import { dispatchNotification, logActivity } from "@/lib/notifications";
import {
  City,
  Country,
  Doctor,
  Media,
  State,
  User,
  UserProfile,
  createWithAutoId,
} from "@/models";

function escapeRx(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeUserPhoto(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s || /^\/?img\/avatar\/(male|female)\.webp$/i.test(s)) {
    return "/img/avatar/avatar.webp";
  }
  return resolvePublicAssetUrl(s, "/img/avatar/avatar.webp");
}

export async function GET(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isBackendStaff(session)) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const requestedStateId = Number(request.nextUrl.searchParams.get("state_id") || 0);
  if (requestedStateId > 0) {
    const cities = await City.find({ state_id: requestedStateId, deleted_at: null })
      .select("id name state_id")
      .sort({ name: 1 })
      .limit(400)
      .lean();
    return NextResponse.json({ status: true, cities });
  }
  const isDoctor = session.roles.includes("doctor") || session.user_type === "doctor";

  const [userDoc, profileDoc, doctorDoc, mediaDoc, countries, ngStates, userStates] = await Promise.all([
    User.findOne({ id: session.id, deleted_at: null }).lean<Record<string, unknown>>(),
    UserProfile.findOne({ user_id: session.id }).lean<Record<string, unknown>>(),
    isDoctor ? Doctor.findOne({ doctor_id: session.id }).lean<Record<string, unknown>>() : Promise.resolve(null),
    Media.findOne({
      model_id: session.id,
      model_type: /User$/i,
      collection_name: "profile_image",
    })
      .sort({ id: -1 })
      .lean<{ url?: string }>(),
    Country.find({ deleted_at: null }).select("id name").sort({ name: 1 }).limit(300).lean<Array<{ id: number; name: string }>>(),
    State.find({ country_id: 160, deleted_at: null }).select("id name country_id").sort({ name: 1 }).lean<Array<Record<string, unknown>>>(),
    State.find({ country_id: { $ne: 160 }, deleted_at: null }).select("id name country_id").sort({ name: 1 }).limit(300).lean<Array<Record<string, unknown>>>(),
  ]);

  if (!userDoc) {
    return NextResponse.json({ status: false, message: "User not found" }, { status: 404 });
  }

  const rawPhoto = mediaDoc?.url || userDoc.profile_image || userDoc.avatar;
  const hasCustomPhoto = Boolean(
    mediaDoc?.url ||
      (userDoc.profile_image && !/^\/?img\/avatar\/(avatar|male|female)\.webp$/i.test(String(userDoc.profile_image).trim()))
  );

  const selectedCountry = Number(userDoc.country || profileDoc?.country || 160);
  const selectedState = Number(userDoc.state || profileDoc?.state || 0);
  const states = [...ngStates, ...userStates];
  const cities = selectedState
    ? await City.find({ state_id: selectedState, deleted_at: null })
        .select("id name state_id")
        .sort({ name: 1 })
        .limit(600)
        .lean()
    : await City.find({
        state_id: { $in: ngStates.map((s) => Number(s.id)) },
        deleted_at: null,
      })
        .select("id name state_id")
        .sort({ name: 1 })
        .limit(1500)
        .lean();

  const sortedCountries = [...countries].sort((a, b) =>
    Number(a.id) === 160 ? -1 : Number(b.id) === 160 ? 1 : String(a.name).localeCompare(String(b.name))
  );

  return NextResponse.json({
    status: true,
    data: {
      id: Number(userDoc.id),
      first_name: String(userDoc.first_name || ""),
      last_name: String(userDoc.last_name || ""),
      email: String(userDoc.email || ""),
      mobile: String(userDoc.mobile || ""),
      gender: String(userDoc.gender || "male"),
      date_of_birth: userDoc.date_of_birth ? String(userDoc.date_of_birth).slice(0, 10) : "",
      address: String(userDoc.address || profileDoc?.address || ""),
      country: selectedCountry ? String(selectedCountry) : "160",
      state: selectedState ? String(selectedState) : "",
      city: String(userDoc.city || profileDoc?.city || ""),
      pincode: String(userDoc.pincode || ""),
      latitude: userDoc.latitude ? String(userDoc.latitude) : "",
      longitude: userDoc.longitude ? String(userDoc.longitude) : "",
      show_in_calender: Number(userDoc.show_in_calender ?? 1),
      profile_image: normalizeUserPhoto(rawPhoto),
      has_custom_photo: hasCustomPhoto,
      user_type: String(userDoc.user_type || session.user_type),
      about_self: String(profileDoc?.about_self || doctorDoc?.Description || ""),
      expert: String(profileDoc?.expert || ""),
      facebook_link: String(profileDoc?.facebook_link || ""),
      instagram_link: String(profileDoc?.instagram_link || ""),
      twitter_link: String(profileDoc?.twitter_link || ""),
      dribbble_link: String(profileDoc?.dribbble_link || ""),
      experience: String(doctorDoc?.experience || ""),
      signature: String(doctorDoc?.Signature || ""),
      google_meet_invite_email: String(userDoc.google_meet_invite_email || ""),
      payout_method: String(userDoc.payout_method || "bank_transfer"),
      bank_name: String(userDoc.bank_name || ""),
      account_number: String(userDoc.account_number || ""),
      account_name: String(userDoc.account_name || ""),
      bank_code: String(userDoc.bank_code || ""),
      payout_notes: String(userDoc.payout_notes || ""),
    },
    options: {
      countries: sortedCountries,
      states,
      cities,
    },
  });
}

export async function POST(request: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
  if (!isBackendStaff(session)) {
    return NextResponse.json({ status: false, message: "Forbidden" }, { status: 403 });
  }

  await connectDB();
  const body = await request.json();
  const action = String(body.action || "update_profile");

  if (action === "update_photo") {
    const remove = Boolean(body.remove) || !String(body.profile_image || "").trim();
    if (remove) {
      await Promise.all([
        User.updateOne(
          { id: session.id },
          { $set: { profile_image: null, avatar: null, updated_at: new Date(), updated_by: session.id } }
        ),
        clearModelMedia({ modelType: "User", modelId: session.id, collectionName: "profile_image" }),
      ]);
      clearAuthCache(session.id);
      return NextResponse.json({
        status: true,
        profile_image: "/img/avatar/avatar.webp",
        message: "Profile photo removed.",
      });
    }

    const cleanUrl = String(body.profile_image).trim();
    await Promise.all([
      User.updateOne(
        { id: session.id },
        { $set: { profile_image: cleanUrl, updated_at: new Date(), updated_by: session.id } }
      ),
      syncMediaFromUrl({
        url: cleanUrl,
        modelType: "App\\Models\\User",
        modelId: session.id,
        collectionName: "profile_image",
      }),
    ]);
    clearAuthCache(session.id);
    return NextResponse.json({
      status: true,
      profile_image: resolvePublicAssetUrl(cleanUrl, "/img/avatar/avatar.webp"),
      message: "Profile photo updated successfully.",
    });
  }

  if (action === "change_password") {
    const dbUser = await User.findOne({ id: session.id }).lean<{ password?: string }>();
    const oldPwd = String(body.old_password || "");
    const newPwd = String(body.new_password || "");
    const confirmPwd = String(body.confirm_password ?? newPwd);

    const ok = await verifyPassword(oldPwd, dbUser?.password);
    if (!ok) {
      return NextResponse.json({ status: false, message: "Old password is incorrect." }, { status: 422 });
    }
    if (newPwd === oldPwd) {
      return NextResponse.json(
        { status: false, message: "New password cannot match your current password." },
        { status: 422 }
      );
    }
    if (newPwd.length < 8) {
      return NextResponse.json(
        { status: false, message: "New password must be at least 8 characters." },
        { status: 422 }
      );
    }
    if (newPwd !== confirmPwd) {
      return NextResponse.json(
        { status: false, message: "Password confirmation does not match." },
        { status: 422 }
      );
    }

    await User.updateOne(
      { id: session.id },
      { $set: { password: await hashPassword(newPwd), updated_at: new Date(), updated_by: session.id } }
    );
    await dispatchNotification({
      type: "change_password",
      recipientUserIds: [session.id],
      variables: { user_id: session.id, user_name: session.full_name },
    });
    return NextResponse.json({ status: true, message: "Password updated successfully." });
  }

  if (action === "save_meet_invite_email") {
    const inviteEmail = String(body.google_meet_invite_email || "").trim().toLowerCase();
    if (inviteEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail)) {
      return NextResponse.json({ status: false, message: "Enter a valid Gmail / Google email address." }, { status: 422 });
    }
    await User.updateOne(
      { id: session.id },
      { $set: { google_meet_invite_email: inviteEmail || null, updated_at: new Date(), updated_by: session.id } }
    );
    clearAuthCache(session.id);
    return NextResponse.json({
      status: true,
      google_meet_invite_email: inviteEmail,
      message: inviteEmail
        ? `Consultation Google invite email saved (${inviteEmail}).`
        : "Consultation Google invite email cleared.",
    });
  }

  if (action === "save_bank_details") {
    const payoutMethod = String(body.payout_method || "bank_transfer").trim();
    const bankName = String(body.bank_name || "").trim();
    const accountNumber = String(body.account_number || "").trim();
    const accountName = String(body.account_name || "").trim();
    const bankCode = String(body.bank_code || "").trim();
    const payoutNotes = String(body.payout_notes || "").trim();

    if (!bankName || !accountNumber || !accountName) {
      return NextResponse.json(
        { status: false, message: "Bank name, account number, and account holder name are required." },
        { status: 422 }
      );
    }

    await User.updateOne(
      { id: session.id },
      {
        $set: {
          payout_method: payoutMethod,
          bank_name: bankName,
          account_number: accountNumber,
          account_name: accountName,
          bank_code: bankCode || null,
          payout_notes: payoutNotes || null,
          updated_at: new Date(),
          updated_by: session.id,
        },
      }
    );

    await logActivity({
      logName: "profile",
      event: "updated",
      description: `Updated payout bank account details (${bankName} - ${accountNumber})`,
      causerId: session.id,
    });

    return NextResponse.json({
      status: true,
      message: "Payout bank account details saved successfully.",
      bank_details: {
        payout_method: payoutMethod,
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName,
        bank_code: bankCode,
        payout_notes: payoutNotes,
      },
    });
  }

  // Standard full PHP Personal Information update
  const firstName = String(body.first_name || "").trim();
  const lastName = String(body.last_name || "").trim();
  const email = String(body.email || session.email || "").trim().toLowerCase();
  const mobile = String(body.mobile || "").trim();

  if (!firstName || !lastName || !email) {
    return NextResponse.json(
      { status: false, message: "First name, last name, and email are required." },
      { status: 422 }
    );
  }

  const emailDup = await User.findOne({
    id: { $ne: session.id },
    email: new RegExp(`^${escapeRx(email)}$`, "i"),
    deleted_at: null,
  }).lean();
  if (emailDup) {
    return NextResponse.json({ status: false, message: `Email "${email}" is already taken.` }, { status: 422 });
  }

  if (mobile) {
    const mobileDup = await User.findOne({
      id: { $ne: session.id },
      mobile: new RegExp(`^${escapeRx(mobile)}$`, "i"),
      deleted_at: null,
    }).lean();
    if (mobileDup) {
      return NextResponse.json({ status: false, message: `Mobile "${mobile}" is already taken.` }, { status: 422 });
    }
  }

  const countryNum = body.country ? Number(body.country) || null : null;
  const stateNum = body.state ? Number(body.state) || null : null;
  const cityNum = body.city ? Number(body.city) || null : null;

  const userSet: Record<string, unknown> = {
    first_name: firstName,
    last_name: lastName,
    email,
    mobile: mobile || null,
    gender: body.gender ? String(body.gender) : session.gender || "male",
    date_of_birth: body.date_of_birth ? String(body.date_of_birth) : null,
    address: body.address ? String(body.address) : null,
    country: countryNum,
    state: stateNum,
    city: cityNum,
    pincode: body.pincode ? String(body.pincode) : null,
    latitude: body.latitude !== undefined && body.latitude !== null && String(body.latitude).trim() !== "" ? String(body.latitude) : null,
    longitude: body.longitude !== undefined && body.longitude !== null && String(body.longitude).trim() !== "" ? String(body.longitude) : null,
    show_in_calender: body.show_in_calender !== undefined ? Number(body.show_in_calender ? 1 : 0) : 1,
    updated_at: new Date(),
    updated_by: session.id,
  };

  if (body.remove_profile_image === true || body.profile_image === null || body.profile_image === "") {
    userSet.profile_image = null;
    userSet.avatar = null;
    await clearModelMedia({ modelType: "User", modelId: session.id, collectionName: "profile_image" });
  } else if (typeof body.profile_image === "string" && body.profile_image.trim()) {
    const imgUrl = body.profile_image.trim();
    if (!/^\/?img\/avatar\/(avatar|male|female)\.webp$/i.test(imgUrl)) {
      userSet.profile_image = imgUrl;
      await syncMediaFromUrl({
        url: imgUrl,
        modelType: "App\\Models\\User",
        modelId: session.id,
        collectionName: "profile_image",
      });
    }
  }

  await User.updateOne({ id: session.id }, { $set: userSet });

  // Sync UserProfile
  const profileSet: Record<string, unknown> = {
    about_self: body.about_self !== undefined ? String(body.about_self || "") : undefined,
    expert: body.expert !== undefined ? String(body.expert || "") : undefined,
    address: body.address ? String(body.address) : null,
    country: countryNum ? String(countryNum) : null,
    state: stateNum ? String(stateNum) : null,
    city: cityNum ? String(cityNum) : null,
    facebook_link: body.facebook_link !== undefined ? String(body.facebook_link || "") || null : undefined,
    instagram_link: body.instagram_link !== undefined ? String(body.instagram_link || "") || null : undefined,
    twitter_link: body.twitter_link !== undefined ? String(body.twitter_link || "") || null : undefined,
    dribbble_link: body.dribbble_link !== undefined ? String(body.dribbble_link || "") || null : undefined,
    updated_at: new Date(),
  };
  for (const k of Object.keys(profileSet)) {
    if (profileSet[k] === undefined) delete profileSet[k];
  }

  const existingProfile = await UserProfile.findOne({ user_id: session.id }).lean<{ id: number }>();
  if (existingProfile) {
    await UserProfile.updateOne({ user_id: session.id }, { $set: profileSet });
  } else {
    await createWithAutoId(UserProfile, "user_profiles", {
      user_id: session.id,
      ...profileSet,
    });
  }

  // Sync Doctor professional details when doctor
  if (session.roles.includes("doctor") || session.user_type === "doctor") {
    const docSet: Record<string, unknown> = {
      experience: String(body.experience || ""),
      Signature: body.signature ? String(body.signature) : null,
      Description: String(body.about_self || body.description || ""),
      updated_at: new Date(),
      updated_by: session.id,
    };
    const existingDoctor = await Doctor.findOne({ doctor_id: session.id }).lean<{ id: number }>();
    if (existingDoctor) {
      await Doctor.updateOne({ doctor_id: session.id }, { $set: docSet });
    } else {
      await createWithAutoId(Doctor, "doctors", {
        doctor_id: session.id,
        status: 1,
        ...docSet,
        created_by: session.id,
      });
    }
  }

  await logActivity({
    logName: "profile",
    event: "updated",
    description: `Updated personal profile for ${firstName} ${lastName}`,
    causerId: session.id,
  });
  clearAuthCache(session.id);

  return NextResponse.json({
    status: true,
    message: "Personal information updated successfully.",
  });
}
