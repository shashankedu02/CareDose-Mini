// The one display formatter. Times are stored in UTC and shown in India (NFR-04).
const formatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hourCycle: "h12", // midnight and noon read 12, never 0
});

/** Formats a timestamp (a Date, or an ISO string with offset) like "8:00 AM". */
export function formatTime(value: Date | string): string {
  const parts = formatter.formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  // en-IN writes "am" and "pm"; the app shows "AM" and "PM".
  return `${part("hour")}:${part("minute")} ${part("dayPeriod").toUpperCase()}`;
}

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
});

// India has no daylight saving, so this offset always holds.
const INDIA = "+05:30";

/** Formats a database `date` ("2026-12-01") like "1 Dec 2026". */
export function formatDate(value: string): string {
  return dateFormatter.format(new Date(`${value}T00:00:00${INDIA}`));
}

/** Formats a database `time` meant in India ("20:00:00") like "8:00 PM". */
export function formatSlotTime(value: string): string {
  return formatTime(`2000-01-01T${value.slice(0, 5)}:00${INDIA}`);
}

const isoDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Today's date in India as "2026-12-01", by the phone's clock. Only for form
 * checks and for which buttons to offer; the database decides.
 */
export function todayInIndia(now: Date = new Date()): string {
  const parts = isoDay.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
