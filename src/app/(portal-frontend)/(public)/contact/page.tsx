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

export default async function ContactPage() {
  const [locale, contact] = await Promise.all([
    getActiveLocale(),
    getSiteSection(SiteSectionConst.CONTACT_SECTION),
  ]);

  return (
    <ContactFormClient
      title={resolveLangField(contact, "title", locale.code)}
      address={String(contact?.address || "")}
      phone={String(contact?.phone || "")}
      email={String(contact?.email || "")}
      schedules={extractSchedules(contact?.schedules)}
    />
  );
}
