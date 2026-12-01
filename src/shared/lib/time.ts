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
