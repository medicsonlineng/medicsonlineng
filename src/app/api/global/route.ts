import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

export const dynamic = "force-dynamic";
import fs from "node:fs";
import path from "node:path";
import { connectDB } from "@/lib/db/mongoose";
import { ContactRequest, Language, Subscribe } from "@/lib/models";
import { apiError, apiSuccess } from "@/lib/auth/helpers";
import { DEFAULT_LANGUAGES } from "@/lib/data/defaults";
import { getBasicSettings, getDefaultCurrency } from "@/lib/data/site-data";
import { buildClientMessages, getTranslationsMap } from "@/lib/i18n";
import { renderBrandedEmailHtml, sendEmail } from "@/lib/mail/mailer";
import { notifyAdminEvent } from "@/lib/realtime/pusher";

let _countriesCache: Array<{ id: number; name: string; phone_code?: string; iso2?: string }> | null = null;
let _statesCache: Array<{ id: number; name: string; country_id: number }> | null = null;
let _citiesByStateCache: Map<number, Array<{ id: number; name: string; state_id: number }>> | null = null;

function loadWorldJson<T>(filename: string): T {
  const filePath = path.join(process.cwd(), "data", "world", filename);
  if (!fs.existsSync(filePath)) return [] as unknown as T;
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
}

export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get("type") || "countries";
  if (type === "countries") {
    if (!_countriesCache) {
      _countriesCache = loadWorldJson("countries.json");
    }
    const res = apiSuccess("Countries loaded", { countries: _countriesCache });
    res.headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=86400");
    return res;
  }
  if (type === "states") {
    const countryId = Number(req.nextUrl.searchParams.get("country_id"));
    if (!_statesCache) _statesCache = loadWorldJson("states.json");
    const states = _statesCache || [];
    const filtered = countryId
      ? states.filter((s) => Number(s.country_id) === countryId)
      : states.slice(0, 100);
    const res = apiSuccess("States loaded", { states: filtered });
    res.headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=86400");
    return res;
  }
  if (type === "cities") {
    const stateId = Number(req.nextUrl.searchParams.get("state_id"));
    if (!stateId) return apiSuccess("Cities loaded", { cities: [] });
    if (!_citiesByStateCache) {
      const allCities = loadWorldJson<Array<{ id: number; name: string; state_id: number }>>("cities.json");
      const map = new Map<number, Array<{ id: number; name: string; state_id: number }>>();
      for (const c of allCities) {
        const sid = Number(c.state_id);
        let list = map.get(sid);
        if (!list) {
          list = [];
          map.set(sid, list);
        }
        if (list.length < 500) list.push(c);
      }
      _citiesByStateCache = map;
    }
    const filtered = _citiesByStateCache.get(stateId) || [];
    const res = apiSuccess("Cities loaded", { cities: filtered });
    res.headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=86400");
    return res;
  }
  if (type === "timezones") {
    const tzs = Intl.supportedValuesOf ? Intl.supportedValuesOf("timeZone") : ["Africa/Lagos", "UTC", "America/New_York", "Europe/London", "Asia/Dhaka"];
    const res = apiSuccess("Timezones loaded", { timezones: tzs });
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  }
  if (type === "currency") {
    const currency = await getDefaultCurrency();
    const res = apiSuccess("Default currency loaded", { currency });
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  }
  return apiError("Unsupported global query type", null, 400);
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");

  if (action === "language-switch") {
    const code = String(body.code || body.target || "en").toLowerCase().trim();
    let matched: { code: string; name: string; dir: "ltr" | "rtl" } | null = null;
    try {
      await connectDB();
      const lang = await Language.findOne({ code }).lean();
      if (lang) matched = { code: lang.code, name: lang.name, dir: lang.dir };
    } catch {
      // Fallback
    }
    if (!matched) {
      const def = DEFAULT_LANGUAGES.find((l) => l.code === code);
      if (def) matched = { code: def.code, name: def.name, dir: def.dir };
    }
    if (!matched) {
      return apiError("Oops! Language Not Found!", null, 404);
    }
    revalidatePath("/", "layout");
    const messages = buildClientMessages(await getTranslationsMap(matched.code));
    const res = apiSuccess(`Language Switch to ${matched.name}`, {
      code: matched.code,
      dir: matched.dir,
      name: matched.name,
      messages,
    });
    res.headers.set("Cache-Control", "no-store");
    res.cookies.set("dh_locale", matched.code, { path: "/", maxAge: 60 * 60 * 24 * 365 });
    res.cookies.set("dh_dir", matched.dir, { path: "/", maxAge: 60 * 60 * 24 * 365 });
    return res;
  }

  if (action === "set-cookie") {
    const type = String(body.type || "allow");
    const maxAge = type === "allow" ? 60 * 60 * 24 * 365 * 5 : 60 * 60 * 24;
    const res = apiSuccess("Cookie preference saved", { approval_status: type });
    res.cookies.set("dh_cookie_consent", type, { path: "/", maxAge });
    return res;
  }

  if (action === "contact-request") {
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const message = String(body.message || "").trim();
    if (!name || !email || !message) {
      return apiError("Name, email, and message are required.", null, 422);
    }
    await connectDB();
    await ContactRequest.create({ name, email, message, reply: false });
    await notifyAdminEvent({
      type: "CONTACT",
      kind: "contact",
      title: `New Contact Message from ${name}`,
      subtitle: email,
      href: "/admin/contact-messages",
    });
    return apiSuccess("Your message has been sent successfully.");
  }

  if (action === "subscribe") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!email || email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return apiError("Please enter a valid email address.", null, 422);
    }
    await connectDB();
    const existing = await Subscribe.findOne({ email }).lean();
    if (existing) {
      return apiError("This email address is already subscribed.", null, 422);
    }
    await Subscribe.create({ email });

    const settings = await getBasicSettings();
    const siteName = settings.site_name || "MedicsOnline";

    try {
      await notifyAdminEvent({
        type: "SUBSCRIBE",
        kind: "subscribe",
        title: "New Newsletter Subscriber",
        subtitle: email,
        href: "/admin/subscribers",
      });
    } catch {
      // Realtime optional
    }

    if (settings.email_notification) {
      try {
        await sendEmail({
          to: email,
          subject: `Subscribed to ${siteName}`,
          html: renderBrandedEmailHtml({
            siteName,
            greeting: "Hello,",
            title: "Newsletter Subscription Confirmed",
            bodyHtml: `<p>Thank you for subscribing to <strong>${siteName}</strong> updates and health announcements. You will now receive our latest news and medical care updates directly in your inbox.</p>`,
          }),
        });
      } catch {
        // Mail failure should not fail subscriber creation
      }
    }

    return apiSuccess("Subscribed successfully!");
  }

  return NextResponse.json({ message: { error: ["Unknown global action"] } }, { status: 400 });
}
