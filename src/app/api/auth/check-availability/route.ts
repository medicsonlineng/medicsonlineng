import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { Clinic, City, Country, State, SystemServiceCategory, User } from "@/models";
import { isMultiVendor } from "@/lib/settings";

function escapeRx(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizePhoneDigits(raw: string): string {
  return String(raw || "").replace(/[^\d]/g, "");
}

export async function GET(request: NextRequest) {
  await connectDB();
  const sp = request.nextUrl.searchParams;

  if (sp.get("clinics") === "1") {
    const [clinics, multiVendor] = await Promise.all([
      Clinic.find({ deleted_at: null, status: 1 })
        .select("id name address")
        .sort({ id: 1 })
        .lean<Array<{ id: number; name: string; address?: string }>>(),
      isMultiVendor(),
    ]);
    return NextResponse.json({ status: true, clinics, multi_vendor: multiVendor });
  }

  if (sp.get("meta") === "1") {
    const countryId = sp.get("country_id") ? Number(sp.get("country_id")) : 0;
    const stateId = sp.get("state_id") ? Number(sp.get("state_id")) : 0;
    const [multiVendor, specializations, countries, states, cities] = await Promise.all([
      isMultiVendor(),
      SystemServiceCategory.find({ deleted_at: null, status: 1 })
        .select("id name")
        .sort({ name: 1 })
        .lean<Array<{ id: number; name: string }>>(),
      Country.find({ deleted_at: null, status: 1 })
        .select("id name")
        .sort({ name: 1 })
        .lean<Array<{ id: number; name: string }>>(),
      countryId > 0
        ? State.find({ country_id: countryId, deleted_at: null, status: 1 })
            .select("id name country_id")
            .sort({ name: 1 })
            .lean<Array<{ id: number; name: string; country_id: number }>>()
        : Promise.resolve([]),
      stateId > 0
        ? City.find({ state_id: stateId, deleted_at: null, status: 1 })
            .select("id name state_id")
            .sort({ name: 1 })
            .lean<Array<{ id: number; name: string; state_id: number }>>()
        : Promise.resolve([]),
    ]);
    return NextResponse.json({
      status: true,
      multi_vendor: multiVendor,
      specializations,
      countries,
      states,
      cities,
    });
  }

  const email = String(sp.get("email") || "").trim().toLowerCase();
  const mobile = String(sp.get("mobile") || sp.get("contact_number") || "").trim();
  return checkAvailability(email, mobile);
}

export async function POST(request: NextRequest) {
  await connectDB();
  const body = await request.json();
  const email = String(body.email || "").trim().toLowerCase();
  const mobile = String(body.mobile || body.contact_number || "").trim();
  return checkAvailability(email, mobile);
}

async function checkAvailability(email: string, mobile: string) {
  let emailAvailable = true;
  let mobileAvailable = true;

  if (email) {
    const dupEmail = await User.findOne({
      email: new RegExp(`^${escapeRx(email)}$`, "i"),
      deleted_at: null,
    }).lean();
    if (dupEmail) emailAvailable = false;
  }

  if (mobile) {
    const digits = normalizePhoneDigits(mobile);
    const tail = digits.length >= 10 ? digits.slice(-10) : digits;
    const dupMobile = await User.findOne({
      deleted_at: null,
      $or: [
        { mobile: new RegExp(`^${escapeRx(mobile)}$`, "i") },
        ...(tail ? [{ mobile: new RegExp(`${escapeRx(tail)}$`) }] : []),
      ],
    }).lean();
    if (dupMobile) mobileAvailable = false;
  }

  const message =
    !emailAvailable && !mobileAvailable
      ? "Both email and phone number are already registered."
      : !emailAvailable
      ? "This email address is already registered."
      : !mobileAvailable
      ? "This phone number is already registered."
      : "Available.";

  return NextResponse.json({
    status: true,
    email_available: emailAvailable,
    mobile_available: mobileAvailable,
    available: emailAvailable && mobileAvailable,
    message,
  });
}
