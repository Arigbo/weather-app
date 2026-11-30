import { describe, expect, it } from "vitest";
import {
  DEFAULT_ALERT_PREFS,
  dailySummary,
  evaluateAlerts,
  filterByPrefs,
  isSummaryDue,
  sanitizePrefs,
} from "@/lib/alerts";
import { headline } from "@/lib/headline";
import { makeForecast } from "./fixtures";

const NOW = "2026-11-30T10:20";

describe("evaluateAlerts", () => {
  it("returns nothing for a calm day", () => {
    const { forecast } = makeForecast();
    expect(evaluateAlerts(forecast, { units: "metric", nowIso: NOW })).toEqual([]);
  });

  it("flags rain within 6 hours once the chance meets the threshold", () => {
    const { forecast } = makeForecast().hour("2026-11-30T14:00", { precipitation_probability: 70, weather_code: 63 });
    const [alert] = evaluateAlerts(forecast, { units: "metric", nowIso: NOW, rainThreshold: 60 });
    expect(alert).toMatchObject({
      kind: "rain",
      severity: "info",
      title: "Rain likely around 2 PM",
      id: "rain:2026-11-30:afternoon",
    });
    expect(alert.body).toContain("70%");
    expect(evaluateAlerts(forecast, { units: "metric", nowIso: NOW, rainThreshold: 80 })).toEqual([]);
  });

  it("ignores rain beyond the 6 hour window", () => {
    const { forecast } = makeForecast().hour("2026-11-30T17:00", { precipitation_probability: 95 });
    expect(evaluateAlerts(forecast, { units: "metric", nowIso: NOW })).toEqual([]);
  });

  it("says 'now' and uses snow wording when it's snowing this hour", () => {
    const { forecast } = makeForecast().hour("2026-11-30T10:00", { precipitation_probability: 90, weather_code: 73 });
    const [alert] = evaluateAlerts(forecast, { units: "metric", nowIso: NOW });
    expect(alert.title).toBe("Snow likely now");
  });

  it("keeps a stable id as the onset hour shifts within the same part of the day", () => {
    const a = makeForecast().hour("2026-11-30T14:00", { precipitation_probability: 80 }).forecast;
    const b = makeForecast().hour("2026-11-30T13:00", { precipitation_probability: 80 }).forecast;
    expect(evaluateAlerts(a, { units: "metric", nowIso: NOW })[0].id).toBe(
      evaluateAlerts(b, { units: "metric", nowIso: NOW })[0].id,
    );
  });

  it("reports a thunderstorm as severe and suppresses the plain rain alert", () => {
    const { forecast } = makeForecast()
      .hour("2026-11-30T15:00", { weather_code: 95, precipitation_probability: 90 })
      .hour("2026-11-30T12:00", { precipitation_probability: 80 });
    const alerts = evaluateAlerts(forecast, { units: "metric", nowIso: NOW });
    expect(alerts.map((a) => a.kind)).toEqual(["severe"]);
    expect(alerts[0].title).toBe("Thunderstorm around 3 PM");
    expect(alerts[0].severity).toBe("severe");
  });

  it("warns about strong gusts and escalates very strong ones", () => {
    const warn = makeForecast().hour("2026-11-30T18:00", { wind_gusts_10m: 75 }).forecast;
    expect(evaluateAlerts(warn, { units: "metric", nowIso: NOW })[0]).toMatchObject({
      kind: "wind",
      severity: "warning",
      title: "Strong wind gusts up to 75 km/h",
    });
    const severe = makeForecast().hour("2026-11-30T18:00", { wind_gusts_10m: 100 }).forecast;
    const alert = evaluateAlerts(severe, { units: "imperial", nowIso: NOW })[0];
    expect(alert.severity).toBe("severe");
    expect(alert.title).toBe("Strong wind gusts up to 62 mph");
  });

  it("flags extreme heat and dangerous cold using apparent temperature", () => {
    const hot = makeForecast().hour("2026-11-30T15:00", { apparent_temperature: 39 }).forecast;
    expect(evaluateAlerts(hot, { units: "imperial", nowIso: NOW })[0].title).toBe("Extreme heat: feels like 102°");
    const cold = makeForecast().hour("2026-11-30T21:00", { apparent_temperature: -18 }).forecast;
    expect(evaluateAlerts(cold, { units: "metric", nowIso: NOW })[0]).toMatchObject({ kind: "cold", id: "cold:2026-11-30" });
  });

  it("flags very high UV only before mid-afternoon", () => {
    const { forecast } = makeForecast();
    forecast.daily.uv_index_max[0] = 9.4;
    expect(evaluateAlerts(forecast, { units: "metric", nowIso: NOW })[0]).toMatchObject({
      kind: "uv",
      title: "Very high UV today (9)",
    });
    expect(evaluateAlerts(forecast, { units: "metric", nowIso: "2026-11-30T16:30" })).toEqual([]);
  });

  it("orders by severity, then time", () => {
    const { forecast } = makeForecast()
      .hour("2026-11-30T12:00", { precipitation_probability: 80 })
      .hour("2026-11-30T20:00", { wind_gusts_10m: 95 });
    forecast.daily.uv_index_max[0] = 10;
    expect(evaluateAlerts(forecast, { units: "metric", nowIso: NOW }).map((a) => a.kind)).toEqual(["wind", "rain", "uv"]);
  });
});

describe("preferences", () => {
  it("filters alerts by the user's chosen categories", () => {
    const { forecast } = makeForecast()
      .hour("2026-11-30T12:00", { precipitation_probability: 80 })
      .hour("2026-11-30T20:00", { wind_gusts_10m: 95 });
    const all = evaluateAlerts(forecast, { units: "metric", nowIso: NOW });
    expect(filterByPrefs(all, { ...DEFAULT_ALERT_PREFS, rain: false }).map((a) => a.kind)).toEqual(["wind"]);
    expect(filterByPrefs(all, { ...DEFAULT_ALERT_PREFS, severe: false }).map((a) => a.kind)).toEqual(["rain"]);
  });

  it("sanitizes untrusted input", () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_ALERT_PREFS);
    expect(sanitizePrefs({ rain: "yes", rainThreshold: 500, summaryHour: -4, uv: true })).toMatchObject({
      rain: true,
      rainThreshold: 100,
      summaryHour: 0,
      uv: true,
    });
  });
});

describe("daily summary", () => {
  it("summarises today", () => {
    const { forecast } = makeForecast();
    forecast.daily.weather_code[0] = 61;
    forecast.daily.precipitation_probability_max[0] = 70;
    forecast.daily.uv_index_max[0] = 6.2;
    expect(dailySummary(forecast, "metric", NOW)).toEqual({
      id: "summary:2026-11-30",
      title: "Today: Light rain, 12° / 24°",
      body: "70% chance of precipitation · Wind up to 15 km/h · UV 6 (high)",
    });
  });

  it("is due within three hours after the chosen time", () => {
    expect(isSummaryDue("2026-11-30T06:59", 7)).toBe(false);
    expect(isSummaryDue("2026-11-30T07:00", 7)).toBe(true);
    expect(isSummaryDue("2026-11-30T09:59", 7)).toBe(true);
    expect(isSummaryDue("2026-11-30T10:00", 7)).toBe(false);
  });
});

describe("headline", () => {
  it("describes upcoming rain", () => {
    const { forecast } = makeForecast().hour("2026-11-30T16:00", { precipitation_probability: 65 });
    expect(headline(forecast, "metric", NOW)).toBe("Rain likely around 4 PM (65%).");
  });

  it("falls back to today's outlook, or tomorrow's in the evening", () => {
    const { forecast } = makeForecast();
    expect(headline(forecast, "metric", NOW)).toBe("Mainly clear today, with a high of 24°.");
    forecast.daily.weather_code[1] = 3;
    expect(headline(forecast, "metric", "2026-11-30T19:10")).toBe("Tomorrow: overcast, high of 24°.");
  });
});
