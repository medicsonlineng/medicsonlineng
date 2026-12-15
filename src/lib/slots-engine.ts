export interface SlotBreakWindow {
  start_break: string;
  end_break: string;
}

export interface DaySessionSlotRule {
  day: string;
  start_time: string;
  end_time: string;
  is_holiday: number;
  breaks: SlotBreakWindow[];
}

export interface DateHolidayWindow {
  date: string; // YYYY-MM-DD
  start_time: string;
  end_time: string;
}

export interface ClinicDoctorScheduleBundle {
  clinicId: number;
  doctorUserId: number;
  slotDuration: number;
  timezone: string;
  timeFormat: string;
  todayStr: string;
  sessionsByDay: Record<string, DaySessionSlotRule>;
  fallbackSessionsByDay: Record<string, DaySessionSlotRule>;
  clinicSessionsByDay: Record<string, DaySessionSlotRule>;
  clinicHolidays: DateHolidayWindow[];
  doctorHolidays: DateHolidayWindow[];
  bookedByDate: Record<string, Array<[number, number]>>;
}

const WEEKDAYS_LOWER = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

export function formatLocalDateYMD(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function normalizeDateYMD(val: unknown): string {
  if (!val) return "";
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return "";
    return val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  const match = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

export function getTodayInTimeZone(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local calendar date
  }
  return formatLocalDateYMD(new Date());
}

export function getNowMinutesInTimeZone(timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZone || "Africa/Lagos",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
    const hRaw = Number(parts.find((p) => p.type === "hour")?.value || 0);
    const mRaw = Number(parts.find((p) => p.type === "minute")?.value || 0);
    const h = hRaw === 24 ? 0 : hRaw;
    if (Number.isFinite(h) && Number.isFinite(mRaw)) {
      return h * 60 + mRaw;
    }
  } catch {
    // Fallback to local clock
  }
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function parseTimeToMinutes(t: string): number {
  const raw = String(t || "00:00").trim();
  const ampmMatch = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (ampmMatch) {
    let h = Number(ampmMatch[1]);
    const m = Number(ampmMatch[2]);
    const period = ampmMatch[3].toUpperCase();
    if (period === "PM" && h < 12) h += 12;
    if (period === "AM" && h === 12) h = 0;
    return h * 60 + m;
  }
  const parts = raw.split(":");
  const h = parseInt(parts[0] || "0", 10);
  const m = parseInt(parts[1] || "0", 10);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function minutesToHHMM(mins: number): string {
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatTimeDisplay(hhmm: string, format = "g:i A"): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr || 0);
  const m = Number(mStr || 0);
  if (format.includes("H")) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, "0")}:${String(m).padStart(2, "0")} ${period}`;
}

export function parseSessionBreaks(raw: unknown): SlotBreakWindow[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === "string" && raw.trim().startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list
    .map((item) => {
      const rec = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      const start_break = String(rec.start_break || rec.start_time || rec.start || "").trim();
      const end_break = String(rec.end_break || rec.end_time || rec.end || "").trim();
      return start_break && end_break ? { start_break, end_break } : null;
    })
    .filter((b): b is SlotBreakWindow => Boolean(b));
}

export function computeSlotsFromBundle(
  bundle: ClinicDoctorScheduleBundle,
  appointmentDate: string
): { rawSlots: string[]; formattedSlots: string[] } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate)) {
    return { rawSlots: [], formattedSlots: [] };
  }

  const dateObj = new Date(`${appointmentDate}T12:00:00Z`);
  if (isNaN(dateObj.getTime())) {
    return { rawSlots: [], formattedSlots: [] };
  }

  const todayStr = getTodayInTimeZone(bundle.timezone);
  if (appointmentDate < todayStr) {
    return { rawSlots: [], formattedSlots: [] };
  }

  const dayLower = WEEKDAYS_LOWER[dateObj.getUTCDay()];
  let session: DaySessionSlotRule | undefined =
    bundle.sessionsByDay[dayLower] ||
    bundle.fallbackSessionsByDay[dayLower] ||
    bundle.clinicSessionsByDay[dayLower];

  if (session && Number(session.is_holiday) === 1) {
    return { rawSlots: [], formattedSlots: [] };
  }

  if (!session) {
    if (dayLower === "sunday") {
      return { rawSlots: [], formattedSlots: [] };
    }
    session = {
      day: dayLower,
      start_time: "09:00",
      end_time: "17:00",
      is_holiday: 0,
      breaks: [],
    };
  }

  const slotDuration = bundle.slotDuration > 0 ? bundle.slotDuration : 15;
  const startMin = parseTimeToMinutes(session.start_time || "09:00");
  const endMin = parseTimeToMinutes(session.end_time || "18:00");
  const breaks = Array.isArray(session.breaks) ? session.breaks : [];

  let candidateMinutes: number[] = [];
  for (let cur = startMin; cur < endMin; cur += slotDuration) {
    const inBreak = breaks.some((b) => {
      const bs = parseTimeToMinutes(b.start_break);
      const be = parseTimeToMinutes(b.end_break);
      return cur >= bs && cur < be;
    });
    if (!inBreak) candidateMinutes.push(cur);
  }

  for (const ch of bundle.clinicHolidays) {
    if (ch.date !== appointmentDate) continue;
    const hs = parseTimeToMinutes(ch.start_time || "00:00");
    const he = parseTimeToMinutes(ch.end_time || "23:59");
    candidateMinutes = candidateMinutes.filter((m) => !(m >= hs && m <= he));
  }

  for (const dh of bundle.doctorHolidays) {
    if (dh.date !== appointmentDate) continue;
    const hs = parseTimeToMinutes(dh.start_time || "00:00");
    const he = parseTimeToMinutes(dh.end_time || "23:59");
    candidateMinutes = candidateMinutes.filter((m) => !(m >= hs && m <= he));
  }

  const bookedRanges = bundle.bookedByDate[appointmentDate] || [];
  if (bookedRanges.length > 0) {
    candidateMinutes = candidateMinutes.filter(
      (m) => !bookedRanges.some(([bs, be]) => m >= bs && m < be)
    );
  }

  if (appointmentDate === todayStr) {
    const nowMin = getNowMinutesInTimeZone(bundle.timezone);
    candidateMinutes = candidateMinutes.filter((m) => m > nowMin);
  }

  const rawSlots = candidateMinutes.map(minutesToHHMM);
  const formattedSlots = rawSlots.map((s) => formatTimeDisplay(s, bundle.timeFormat || "g:i A"));
  return { rawSlots, formattedSlots };
}

export function addDaysToYMD(ymd: string, deltaDays: number): string {
  const base = new Date(`${ymd}T12:00:00Z`);
  if (isNaN(base.getTime())) return ymd;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

export function findNextAvailableDateFromBundle(
  bundle: ClinicDoctorScheduleBundle,
  fromDate: string,
  maxDays = 14
): string | null {
  for (let offset = 1; offset <= maxDays; offset++) {
    const candidate = addDaysToYMD(fromDate, offset);
    const res = computeSlotsFromBundle(bundle, candidate);
    if (res.rawSlots.length > 0) {
      return candidate;
    }
  }
  return null;
}
