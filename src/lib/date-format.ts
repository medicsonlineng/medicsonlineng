export const PHP_DATE_FORMATS: Array<{ value: string; label?: string }> = [
  { value: "Y-m-d" },
  { value: "m-d-Y" },
  { value: "d-m-Y" },
  { value: "d/m/Y" },
  { value: "m/d/Y" },
  { value: "Y/m/d" },
  { value: "Y.m.d" },
  { value: "d.m.Y" },
  { value: "m.d.Y" },
  { value: "jS M Y" },
  { value: "M jS Y" },
  { value: "D, M d, Y" },
  { value: "D, d M, Y" },
  { value: "D, M jS Y" },
  { value: "D, jS M Y" },
  { value: "F j, Y" },
  { value: "d F, Y" },
  { value: "jS F, Y" },
  { value: "l jS F Y" },
  { value: "l, F j, Y" },
];

export const PHP_TIME_FORMATS: Array<{ value: string; description: string }> = [
  { value: "g:i A", description: "12-Hour" },
  { value: "h:i A", description: "12-Hour Padded" },
  { value: "H:i", description: "24-Hour" },
  { value: "H:i:s", description: "24-Hour with Seconds" },
  { value: "H:i:s T", description: "24-Hour with TZ" },
];

export const PHP_TIMEZONES: string[] = [
  "Africa/Lagos",
  "UTC",
  "Africa/Abidjan",
  "Africa/Accra",
  "Africa/Addis_Ababa",
  "Africa/Algiers",
  "Africa/Cairo",
  "Africa/Casablanca",
  "Africa/Dar_es_Salaam",
  "Africa/Johannesburg",
  "Africa/Kampala",
  "Africa/Khartoum",
  "Africa/Kigali",
  "Africa/Kinshasa",
  "Africa/Nairobi",
  "Africa/Tunis",
  "America/Anchorage",
  "America/Argentina/Buenos_Aires",
  "America/Bogota",
  "America/Chicago",
  "America/Denver",
  "America/Halifax",
  "America/Los_Angeles",
  "America/Mexico_City",
  "America/New_York",
  "America/Phoenix",
  "America/Sao_Paulo",
  "America/Toronto",
  "America/Vancouver",
  "Asia/Baghdad",
  "Asia/Bangkok",
  "Asia/Beirut",
  "Asia/Colombo",
  "Asia/Dhaka",
  "Asia/Dubai",
  "Asia/Hong_Kong",
  "Asia/Jakarta",
  "Asia/Jerusalem",
  "Asia/Karachi",
  "Asia/Kathmandu",
  "Asia/Kolkata",
  "Asia/Kuala_Lumpur",
  "Asia/Manila",
  "Asia/Qatar",
  "Asia/Riyadh",
  "Asia/Seoul",
  "Asia/Shanghai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Adelaide",
  "Australia/Brisbane",
  "Australia/Melbourne",
  "Australia/Perth",
  "Australia/Sydney",
  "Europe/Amsterdam",
  "Europe/Athens",
  "Europe/Berlin",
  "Europe/Brussels",
  "Europe/Dublin",
  "Europe/Istanbul",
  "Europe/Lisbon",
  "Europe/London",
  "Europe/Madrid",
  "Europe/Moscow",
  "Europe/Paris",
  "Europe/Rome",
  "Europe/Stockholm",
  "Europe/Zurich",
  "Pacific/Auckland",
  "Pacific/Honolulu",
];

function ordinalSuffix(day: number): string {
  if (day >= 11 && day <= 13) return "th";
  switch (day % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
}

function getDateParts(date: Date, timeZone?: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  shortWeekday: string;
  longWeekday: string;
  shortMonth: string;
  longMonth: string;
  tzName: string;
} {
  const safeTz = timeZone || "Africa/Lagos";
  const formatWithZone = (tz: string) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hour12: false,
      weekday: "long",
    }).formatToParts(date);

    const monthShort = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short" }).format(date);
    const monthLong = new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "long" }).format(date);
    const wdShort = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(date);
    const wdLong = parts.find((p) => p.type === "weekday")?.value || "";
    const tzPart =
      new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
        .formatToParts(date)
        .find((p) => p.type === "timeZoneName")?.value || "UTC";

    const getNum = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
    const rawHour = getNum("hour");
    return {
      year: getNum("year"),
      month: getNum("month"),
      day: getNum("day"),
      hour: rawHour === 24 ? 0 : rawHour,
      minute: getNum("minute"),
      second: getNum("second"),
      shortWeekday: wdShort,
      longWeekday: wdLong,
      shortMonth: monthShort,
      longMonth: monthLong,
      tzName: tzPart,
    };
  };

  try {
    return formatWithZone(safeTz);
  } catch {
    return formatWithZone("UTC");
  }
}

export function formatWithPhpDate(
  input: Date | string | number | null | undefined,
  phpFormat = "Y-m-d",
  timeZone = "Africa/Lagos"
): string {
  if (input === null || input === undefined || input === "") return "-";
  let d: Date;
  if (input instanceof Date) {
    d = input;
  } else if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const [yy, mm, dd] = input.trim().split("-").map(Number);
    d = new Date(Date.UTC(yy, mm - 1, dd, 12, 0, 0));
  } else {
    d = new Date(input);
  }
  if (isNaN(d.getTime())) return String(input);

  const p = getDateParts(d, timeZone);
  const pad2 = (n: number) => String(n).padStart(2, "0");

  switch (phpFormat) {
    case "Y-m-d":
      return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
    case "m-d-Y":
      return `${pad2(p.month)}-${pad2(p.day)}-${p.year}`;
    case "d-m-Y":
      return `${pad2(p.day)}-${pad2(p.month)}-${p.year}`;
    case "d/m/Y":
      return `${pad2(p.day)}/${pad2(p.month)}/${p.year}`;
    case "m/d/Y":
      return `${pad2(p.month)}/${pad2(p.day)}/${p.year}`;
    case "Y/m/d":
      return `${p.year}/${pad2(p.month)}/${pad2(p.day)}`;
    case "Y.m.d":
      return `${p.year}.${pad2(p.month)}.${pad2(p.day)}`;
    case "d.m.Y":
      return `${pad2(p.day)}.${pad2(p.month)}.${p.year}`;
    case "m.d.Y":
      return `${pad2(p.month)}.${pad2(p.day)}.${p.year}`;
    case "jS M Y":
      return `${p.day}${ordinalSuffix(p.day)} ${p.shortMonth} ${p.year}`;
    case "M jS Y":
      return `${p.shortMonth} ${p.day}${ordinalSuffix(p.day)} ${p.year}`;
    case "M d, Y":
      return `${p.shortMonth} ${pad2(p.day)}, ${p.year}`;
    case "D, M d, Y":
      return `${p.shortWeekday}, ${p.shortMonth} ${pad2(p.day)}, ${p.year}`;
    case "D, d M, Y":
      return `${p.shortWeekday}, ${pad2(p.day)} ${p.shortMonth}, ${p.year}`;
    case "D, M jS Y":
      return `${p.shortWeekday}, ${p.shortMonth} ${p.day}${ordinalSuffix(p.day)} ${p.year}`;
    case "D, jS M Y":
      return `${p.shortWeekday}, ${p.day}${ordinalSuffix(p.day)} ${p.shortMonth} ${p.year}`;
    case "F j, Y":
      return `${p.longMonth} ${p.day}, ${p.year}`;
    case "d F, Y":
      return `${pad2(p.day)} ${p.longMonth}, ${p.year}`;
    case "jS F, Y":
      return `${p.day}${ordinalSuffix(p.day)} ${p.longMonth}, ${p.year}`;
    case "l jS F Y":
      return `${p.longWeekday} ${p.day}${ordinalSuffix(p.day)} ${p.longMonth} ${p.year}`;
    case "l, F j, Y":
      return `${p.longWeekday}, ${p.longMonth} ${p.day}, ${p.year}`;
    default:
      return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
  }
}

export function formatWithPhpTime(
  input: Date | string | number | null | undefined,
  phpFormat = "g:i A",
  timeZone = "Africa/Lagos"
): string {
  if (input === null || input === undefined || input === "") return "-";
  let hour = 0;
  let minute = 0;
  let second = 0;
  let tzName = "UTC";

  if (typeof input === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(input.trim())) {
    const parts = input.trim().split(":").map(Number);
    hour = parts[0] || 0;
    minute = parts[1] || 0;
    second = parts[2] || 0;
  } else {
    const d = input instanceof Date ? input : new Date(input);
    if (isNaN(d.getTime())) return String(input);
    const p = getDateParts(d, timeZone);
    hour = p.hour;
    minute = p.minute;
    second = p.second;
    tzName = p.tzName;
  }

  const pad2 = (n: number) => String(n).padStart(2, "0");
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;

  switch (phpFormat) {
    case "H:i":
      return `${pad2(hour)}:${pad2(minute)}`;
    case "H:i:s":
      return `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
    case "H:i:s T":
      return `${pad2(hour)}:${pad2(minute)}:${pad2(second)} ${tzName}`;
    case "h:i A":
      return `${pad2(h12)}:${pad2(minute)} ${ampm}`;
    case "g:i A":
    default:
      return `${h12}:${pad2(minute)} ${ampm}`;
  }
}
