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
