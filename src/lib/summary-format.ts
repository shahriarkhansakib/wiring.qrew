/**
 * Formats "today" in the summary's IANA time zone (e.g. `Asia/Dhaka`), falling back to UTC
 * if the time zone string is invalid.
 */
export function formatTodayInTimeZone(timeZone: string, now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
    }).format(now);
  } catch {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
    }).format(now);
  }
}

/** Formats an ISO timestamp as `YYYY-MM-DD`. */
export function formatIsoDateShort(iso: string): string {
  if (!iso) return "—";
  return iso.length >= 10 ? iso.slice(0, 10) : iso;
}

const DHAKA_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Dhaka",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * The calendar day of a timestamp in Bangladesh, as `YYYY-MM-DD`. Cutting the text instead gives
 * the UTC day, which is the day before from midnight to 6:00.
 */
export function formatDhakaDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : DHAKA_DATE.format(date);
}
