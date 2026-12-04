import { getSiteSection } from "@/lib/data/site-data";
import { getActiveLocale, resolveLangField } from "@/lib/i18n";
import { SiteSectionConst } from "@/lib/constants";
import ContactFormClient from "@/components/frontend/ContactFormClient";

export const dynamic = "force-dynamic";

function extractSchedules(raw: unknown): string[] {
  if (!raw || typeof raw !== "object") return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item) =>
        typeof item === "string"
          ? item
          : String((item as Record<string, unknown>)?.schedule || "")
      )
      .filter(Boolean);
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.schedule === "string" && obj.schedule.trim()) {
    return [obj.schedule.trim()];
  }
  return Object.values(obj)
    .map((item) =>
      typeof item === "string"
        ? item
        : String((item as Record<string, unknown>)?.schedule || "")
    )
    .filter(Boolean);
}

function resolveEmbedMapUrl(rawMap: unknown, fallbackAddress: string): string {
  let raw = String(rawMap || "").trim();
  if (raw.includes("<iframe")) {
    const match = raw.match(/src=["']([^"']+)["']/i);
    if (match?.[1]) raw = match[1].trim();
  }
  if (!raw) {
    const q = fallbackAddress || "Lagos, Nigeria";
    return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
  }
  if (/^https?:\/\//i.test(raw)) {
    if (raw.includes("/maps/embed") || raw.includes("output=embed")) return raw;
    return `https://maps.google.com/maps?q=${encodeURIComponent(raw)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
  }
  return `https://maps.google.com/maps?q=${encodeURIComponent(raw)}&t=&z=13&ie=UTF8&iwloc=&output=embed`;
}

export default async function ContactPage() {
  const [locale, contact] = await Promise.all([
    getActiveLocale(),
    getSiteSection(SiteSectionConst.CONTACT_SECTION),
  ]);

  const address = String(contact?.address || "");

  return (
    <ContactFormClient
      title={resolveLangField(contact, "title", locale.code)}
      description={resolveLangField(contact, "description", locale.code)}
      address={address}
      phone={String(contact?.phone || "")}
      email={String(contact?.email || "")}
      schedules={extractSchedules(contact?.schedules)}
      mapUrl={resolveEmbedMapUrl(contact?.map_url, address)}
    />
  );
}
