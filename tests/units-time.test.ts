import { describe, expect, it } from "vitest";
import {
  aqiBand,
  compassDirection,
  formatPrecip,
  formatPressure,
  formatTemp,
  formatVisibility,
  formatWind,
  temp,
  uvBand,
} from "@/lib/units";
import {
  currentHourIndex,
  formatClock,
  formatHour,
  formatWeekday,
  localNowIso,
  minutesBetween,
  relativeTime,
} from "@/lib/time";
import { describeCode, isWet } from "@/lib/weather/codes";
import { describePlace, forecastUrl, geocodingToPlace, placeKey } from "@/lib/weather/client";

describe("units", () => {
  it("converts temperature", () => {
    expect(temp(0, "metric")).toBe(0);
    expect(temp(0, "imperial")).toBe(32);
    expect(temp(37, "imperial")).toBe(99);
    expect(formatTemp(-3.6, "metric")).toBe("-4°");
  });

  it("formats wind, precipitation, visibility and pressure", () => {
    expect(formatWind(36, "metric")).toBe("36 km/h");
    expect(formatWind(100, "imperial")).toBe("62 mph");
    expect(formatPrecip(0.4, "metric")).toBe("0.4 mm");
    expect(formatPrecip(12.6, "metric")).toBe("13 mm");
    expect(formatPrecip(25.4, "imperial")).toBe("1.0 in");
    expect(formatVisibility(24000, "metric")).toBe("24 km");
    expect(formatVisibility(2500, "metric")).toBe("2.5 km");
    expect(formatVisibility(16093, "imperial")).toBe("10 mi");
    expect(formatPressure(1013.2, "metric")).toBe("1013 hPa");
    expect(formatPressure(1013.25, "imperial")).toBe("29.92 inHg");
  });

  it("maps compass directions including wraparound", () => {
    expect(compassDirection(0)).toBe("N");
    expect(compassDirection(359)).toBe("N");
    expect(compassDirection(225)).toBe("SW");
    expect(compassDirection(-90)).toBe("W");
  });

  it("bands UV and AQI", () => {
    expect(uvBand(2).label).toBe("Low");
    expect(uvBand(8).label).toBe("Very high");
    expect(uvBand(11).level).toBe(4);
    expect(aqiBand(42).label).toBe("Good");
    expect(aqiBand(151).label).toBe("Unhealthy");
  });
});

describe("time", () => {
  it("formats location wall-clock times without shifting by the viewer's timezone", () => {
    expect(formatHour("2026-11-30T14:00")).toBe("2 PM");
    expect(formatHour("2026-11-30T00:00")).toBe("12 AM");
    expect(formatClock("2026-11-30T06:45")).toBe("6:45 AM");
    expect(formatClock("2026-11-30T18:05", false)).toBe("18:05");
    expect(formatWeekday("2026-11-30")).toBe("Mon");
  });

  it("derives location-local now from the UTC offset", () => {
    const utc = Date.UTC(2026, 10, 30, 23, 30);
    expect(localNowIso(3600, utc)).toBe("2026-12-01T00:30");
    expect(localNowIso(-5 * 3600, utc)).toBe("2026-11-30T18:30");
  });

  it("finds the current hourly slot", () => {
    const times = ["2026-11-30T09:00", "2026-11-30T10:00", "2026-11-30T11:00"];
    expect(currentHourIndex(times, "2026-11-30T10:45")).toBe(1);
    expect(currentHourIndex(times, "2026-11-30T08:10")).toBe(0);
    expect(currentHourIndex(times, "2026-12-01T08:10")).toBe(2);
  });

  it("computes durations and relative times", () => {
    expect(minutesBetween("2026-11-30T06:45", "2026-11-30T18:30")).toBe(705);
    const now = 1_000_000_000;
    expect(relativeTime(now - 10_000, now)).toBe("just now");
    expect(relativeTime(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(relativeTime(now - 3 * 3600_000, now)).toBe("3 h ago");
  });
});

describe("weather codes and client helpers", () => {
  it("describes WMO codes", () => {
    expect(describeCode(0)).toEqual({ label: "Clear sky", group: "clear" });
    expect(describeCode(95).group).toBe("storm");
    expect(describeCode(1234).label).toBe("Unknown");
    expect(isWet(61)).toBe(true);
    expect(isWet(3)).toBe(false);
  });

  it("builds the forecast URL with metric units and local timezone", () => {
    const url = new URL(forecastUrl(6.45412, 3.39467));
    expect(url.searchParams.get("latitude")).toBe("6.454");
    expect(url.searchParams.get("timezone")).toBe("auto");
    expect(url.searchParams.get("forecast_days")).toBe("7");
    expect(url.searchParams.get("hourly")).toContain("precipitation_probability");
    expect(url.searchParams.has("temperature_unit")).toBe(false);
  });

  it("maps geocoding results and keys places by coordinates", () => {
    const place = geocodingToPlace({
      id: 1,
      name: "Paris",
      latitude: 48.85341,
      longitude: 2.3488,
      country: "France",
      country_code: "FR",
      admin1: "Île-de-France",
    });
    expect(place.id).toBe(placeKey(48.85341, 2.3488));
    expect(place.id).toBe("48.853,2.349");
    expect(describePlace(place)).toBe("Île-de-France, France");
    expect(describePlace(geocodingToPlace({ id: 2, name: "Lagos", latitude: 0, longitude: 0, admin1: "Lagos", country: "Nigeria" }))).toBe("Nigeria");
  });
});
