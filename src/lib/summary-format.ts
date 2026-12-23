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

/**
 * Returns `YYYY-MM-DD` for "today" in the given IANA time zone (falling back to the
 * local calendar date if omitted or invalid).
 */
export function todayIsoDateInTimeZone(timeZone?: string, now: Date = new Date()): string {
  if (timeZone) {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now);
    } catch {
      // fall through to local date
    }
  }
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
