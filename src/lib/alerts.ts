import { describeCode, SEVERE_CODES } from "./weather/codes";
import type { Forecast } from "./weather/types";
import { formatTemp, formatWind, uvBand, type UnitSystem } from "./units";
import { currentHourIndex, formatHour, localNowIso } from "./time";

/**
 * Pure alert evaluation. The same code runs in the browser (in-app panel and
 * foreground notifications), in /api/alerts (service-worker background sync)
 * and in the push cron, so every surface agrees on what is worth telling the
 * user about.
 */

export type AlertKind = "rain" | "severe" | "wind" | "heat" | "cold" | "uv";
export type AlertSeverity = "info" | "warning" | "severe";

export interface WeatherAlert {
  /** Stable per event, so repeat checks don't re-notify. */
  id: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  body: string;
  /** Location wall-clock time the event starts. */
  at: string;
}

export interface AlertPrefs {
  /** Master switch for browser/push notifications. */
  enabled: boolean;
  rain: boolean;
  /** Minimum precipitation probability (%) that counts as "rain likely". */
  rainThreshold: number;
  /** Thunderstorms, heavy rain/snow and damaging wind. */
  severe: boolean;
  /** Extreme heat and dangerous cold. */
  temperature: boolean;
  uv: boolean;
  dailySummary: boolean;
  /** Local hour (0–23) to send the daily summary. */
  summaryHour: number;
}

export const DEFAULT_ALERT_PREFS: AlertPrefs = {
  enabled: false,
  rain: true,
  rainThreshold: 60,
  severe: true,
  temperature: true,
  uv: false,
  dailySummary: false,
  summaryHour: 7,
};

export const THRESHOLDS = {
  rainWindowHours: 6,
  severeWindowHours: 12,
  windGustKmh: 70,
  severeWindGustKmh: 90,
  heatApparentC: 35,
  coldApparentC: -10,
  uvIndex: 8,
} as const;

const SEVERITY_RANK: Record<AlertSeverity, number> = { severe: 0, warning: 1, info: 2 };

function period(iso: string): string {
  const h = Number(iso.slice(11, 13));
  if (h < 6) return "night";
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "evening";
}

function whenPhrase(iso: string, nowIso: string): string {
  const sameHour = iso.slice(0, 13) === nowIso.slice(0, 13);
  if (sameHour) return "now";
  const sameDay = iso.slice(0, 10) === nowIso.slice(0, 10);
  return `${sameDay ? "" : "tomorrow "}around ${formatHour(iso)}`.trim();
}

export function evaluateAlerts(
  forecast: Forecast,
  options: { units: UnitSystem; rainThreshold?: number; nowIso?: string },
): WeatherAlert[] {
  const { hourly, daily } = forecast;
  const units = options.units;
  const nowIso = options.nowIso ?? localNowIso(forecast.utc_offset_seconds);
  const threshold = options.rainThreshold ?? DEFAULT_ALERT_PREFS.rainThreshold;
  const start = currentHourIndex(hourly.time, nowIso);
  const today = nowIso.slice(0, 10);
  const alerts: WeatherAlert[] = [];

  const window = (hours: number) => {
    const out: number[] = [];
    for (let i = start; i < Math.min(start + hours, hourly.time.length); i++) out.push(i);
    return out;
  };

  // Severe conditions first: if a storm is coming, a separate "rain" alert is noise.
  const severeIdx = window(THRESHOLDS.severeWindowHours).find((i) =>
    SEVERE_CODES.has(hourly.weather_code[i]),
  );
  if (severeIdx !== undefined) {
    const at = hourly.time[severeIdx];
    const { label, group } = describeCode(hourly.weather_code[severeIdx]);
    alerts.push({
      id: `severe:${group}:${at.slice(0, 10)}:${period(at)}`,
      kind: "severe",
      severity: "severe",
      title: `${label} ${whenPhrase(at, nowIso)}`,
      body:
        group === "storm"
          ? "Thunderstorms expected. Stay indoors and away from tall objects if you hear thunder."
          : "Heavy precipitation expected. Allow extra travel time.",
      at,
    });
  }

  const rainIdx = window(THRESHOLDS.rainWindowHours).find(
    (i) => (hourly.precipitation_probability[i] ?? 0) >= threshold,
  );
  if (rainIdx !== undefined && severeIdx === undefined) {
    const at = hourly.time[rainIdx];
    const pop = hourly.precipitation_probability[rainIdx] ?? 0;
    const { group } = describeCode(hourly.weather_code[rainIdx]);
    const what = group === "snow" ? "Snow" : "Rain";
    const when = whenPhrase(at, nowIso);
    alerts.push({
      id: `rain:${at.slice(0, 10)}:${period(at)}`,
      kind: "rain",
      severity: "info",
      title: when === "now" ? `${what} likely now` : `${what} likely ${when}`,
      body: `${pop}% chance of ${what.toLowerCase()}. ${what === "Snow" ? "Dress warmly" : "Grab an umbrella"} before heading out.`,
      at,
    });
  }

  const gustWindow = window(THRESHOLDS.severeWindowHours);
  let gustIdx = -1;
  for (const i of gustWindow) {
    if (gustIdx === -1 || hourly.wind_gusts_10m[i] > hourly.wind_gusts_10m[gustIdx]) gustIdx = i;
  }
  if (gustIdx !== -1 && hourly.wind_gusts_10m[gustIdx] >= THRESHOLDS.windGustKmh) {
    const gust = hourly.wind_gusts_10m[gustIdx];
    const at = hourly.time[gustIdx];
    alerts.push({
      id: `wind:${at.slice(0, 10)}`,
      kind: "wind",
      severity: gust >= THRESHOLDS.severeWindGustKmh ? "severe" : "warning",
      title: `Strong wind gusts up to ${formatWind(gust, units)}`,
      body: `Strongest ${whenPhrase(at, nowIso)}. Secure loose objects outdoors.`,
      at,
    });
  }

  const next12 = window(12);
  if (next12.length) {
    const hottest = next12.reduce((a, b) =>
      hourly.apparent_temperature[b] > hourly.apparent_temperature[a] ? b : a,
    );
    if (hourly.apparent_temperature[hottest] >= THRESHOLDS.heatApparentC) {
      const at = hourly.time[hottest];
      alerts.push({
        id: `heat:${at.slice(0, 10)}`,
        kind: "heat",
        severity: "warning",
        title: `Extreme heat: feels like ${formatTemp(hourly.apparent_temperature[hottest], units)}`,
        body: `Peaks ${whenPhrase(at, nowIso)}. Stay hydrated and limit time in direct sun.`,
        at,
      });
    }
    const coldest = next12.reduce((a, b) =>
      hourly.apparent_temperature[b] < hourly.apparent_temperature[a] ? b : a,
    );
    if (hourly.apparent_temperature[coldest] <= THRESHOLDS.coldApparentC) {
      const at = hourly.time[coldest];
      alerts.push({
        id: `cold:${at.slice(0, 10)}`,
        kind: "cold",
        severity: "warning",
        title: `Dangerous cold: feels like ${formatTemp(hourly.apparent_temperature[coldest], units)}`,
        body: `Coldest ${whenPhrase(at, nowIso)}. Cover exposed skin to avoid frostbite.`,
        at,
      });
    }
  }

  const todayIdx = daily.time.indexOf(today);
  const uvMax = todayIdx === -1 ? null : daily.uv_index_max[todayIdx];
  if (uvMax !== null && uvMax >= THRESHOLDS.uvIndex && Number(nowIso.slice(11, 13)) < 16) {
    alerts.push({
      id: `uv:${today}`,
      kind: "uv",
      severity: "info",
      title: `${uvBand(uvMax).label} UV today (${Math.round(uvMax)})`,
      body: "Wear sunscreen and seek shade around midday.",
      at: `${today}T12:00`,
    });
  }

  return alerts.sort(
    (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.at.localeCompare(b.at),
  );
}

/** Which alerts the user asked to be notified about. */
export function filterByPrefs(alerts: WeatherAlert[], prefs: AlertPrefs): WeatherAlert[] {
  return alerts.filter((a) => {
    switch (a.kind) {
      case "rain":
        return prefs.rain;
      case "severe":
      case "wind":
        return prefs.severe;
      case "heat":
      case "cold":
        return prefs.temperature;
      case "uv":
        return prefs.uv;
    }
  });
}

export interface DailySummary {
  id: string;
  title: string;
  body: string;
}

export function dailySummary(
  forecast: Forecast,
  units: UnitSystem,
  nowIso: string = localNowIso(forecast.utc_offset_seconds),
): DailySummary | null {
  const { daily } = forecast;
  const today = nowIso.slice(0, 10);
  const i = daily.time.indexOf(today);
  if (i === -1) return null;
  const { label } = describeCode(daily.weather_code[i]);
  const parts: string[] = [];
  const pop = daily.precipitation_probability_max[i];
  if (pop !== null && pop >= 20) parts.push(`${pop}% chance of precipitation`);
  parts.push(`Wind up to ${formatWind(daily.wind_speed_10m_max[i], units)}`);
  const uv = daily.uv_index_max[i];
  if (uv !== null && uv >= 3) parts.push(`UV ${Math.round(uv)} (${uvBand(uv).label.toLowerCase()})`);
  return {
    id: `summary:${today}`,
    title: `Today: ${label}, ${formatTemp(daily.temperature_2m_min[i], units)} / ${formatTemp(daily.temperature_2m_max[i], units)}`,
    body: parts.join(" · "),
  };
}

/**
 * The summary goes out within a 3-hour window after the chosen hour, so an
 * hourly scheduler that runs a little late (or skips a beat) still delivers it
 * once — dedup by `summary.id` prevents repeats.
 */
export function isSummaryDue(nowIso: string, summaryHour: number): boolean {
  const h = Number(nowIso.slice(11, 13));
  return h >= summaryHour && h < summaryHour + 3;
}

export function sanitizePrefs(input: unknown): AlertPrefs {
  const p = (typeof input === "object" && input !== null ? input : {}) as Partial<AlertPrefs>;
  const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
  const num = (v: unknown, d: number, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
  const d = DEFAULT_ALERT_PREFS;
  return {
    enabled: bool(p.enabled, d.enabled),
    rain: bool(p.rain, d.rain),
    rainThreshold: num(p.rainThreshold, d.rainThreshold, 10, 100),
    severe: bool(p.severe, d.severe),
    temperature: bool(p.temperature, d.temperature),
    uv: bool(p.uv, d.uv),
    dailySummary: bool(p.dailySummary, d.dailySummary),
    summaryHour: num(p.summaryHour, d.summaryHour, 0, 23),
  };
}
