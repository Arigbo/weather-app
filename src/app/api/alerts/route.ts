import { NextResponse } from "next/server";
import { dailySummary, evaluateAlerts, filterByPrefs, isSummaryDue, sanitizePrefs } from "@/lib/alerts";
import { localNowIso } from "@/lib/time";
import { fetchForecast } from "@/lib/weather/client";
import { parseCoords, parseUnits, ValidationError } from "@/lib/push/validate";

/**
 * Used by the service worker's periodic background sync: given a location and
 * the user's preferences, return what (if anything) to notify about. Keeps
 * the alert rules in one TypeScript module instead of duplicating them in sw.js.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const { latitude, longitude } = parseCoords(body.latitude, body.longitude);
    const prefs = sanitizePrefs(body.prefs);
    const units = parseUnits(body.units);

    const forecast = await fetchForecast(latitude, longitude, { next: { revalidate: 600 } });
    const nowIso = localNowIso(forecast.utc_offset_seconds);
    const alerts = filterByPrefs(
      evaluateAlerts(forecast, { units, rainThreshold: prefs.rainThreshold, nowIso }),
      prefs,
    );
    const summary =
      prefs.dailySummary && isSummaryDue(nowIso, prefs.summaryHour)
        ? dailySummary(forecast, units, nowIso)
        : null;

    return NextResponse.json({ alerts, summary });
  } catch (err) {
    if (err instanceof ValidationError || err instanceof SyntaxError) {
      return NextResponse.json({ error: (err as Error).message }, { status: 400 });
    }
    console.error("[alerts] failed", err);
    return NextResponse.json({ error: "Could not evaluate alerts" }, { status: 502 });
  }
}
