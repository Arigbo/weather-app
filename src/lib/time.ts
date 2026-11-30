/**
 * Open-Meteo is called with `timezone=auto`, so every timestamp it returns is
 * the *location's* wall-clock time without an offset ("2026-11-30T14:00").
 * We deliberately format those as UTC so the viewer's own timezone never
 * shifts them — a forecast for Tokyo should say 9 AM, not 1 AM.
 */

function wallClock(iso: string): Date {
  return new Date(iso.length === 10 ? `${iso}T00:00Z` : `${iso}Z`);
}

export function formatHour(iso: string, hour12 = true): string {
  return wallClock(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    ...(hour12 ? {} : { minute: "2-digit" }),
    hour12,
    timeZone: "UTC",
  });
}

export function formatClock(iso: string, hour12 = true): string {
  return wallClock(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12,
    timeZone: "UTC",
  });
}

export function formatWeekday(iso: string, style: "long" | "short" = "short"): string {
  return wallClock(iso).toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" });
}

export function formatLongDate(iso: string): string {
  return wallClock(iso).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatShortDate(iso: string): string {
  return wallClock(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Location-local "now" as a wall-clock ISO string, e.g. "2026-11-30T14:05". */
export function localNowIso(utcOffsetSeconds: number, now: number = Date.now()): string {
  return new Date(now + utcOffsetSeconds * 1000).toISOString().slice(0, 16);
}

/**
 * Index of the hourly slot containing `nowIso` (or the first slot after it).
 * Falls back to 0 so callers never index off the front of the array.
 */
export function currentHourIndex(hourlyTimes: string[], nowIso: string): number {
  const hourKey = nowIso.slice(0, 13);
  const idx = hourlyTimes.findIndex((t) => t.slice(0, 13) >= hourKey);
  return idx === -1 ? Math.max(0, hourlyTimes.length - 1) : idx;
}

/** Minutes between two wall-clock ISO strings. */
export function minutesBetween(a: string, b: string): number {
  return (wallClock(b).getTime() - wallClock(a).getTime()) / 60000;
}

export function relativeTime(ms: number, now: number = Date.now()): string {
  const diff = Math.round((now - ms) / 1000);
  if (diff < 45) return "just now";
  const mins = Math.round(diff / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}
