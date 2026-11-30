import type { Forecast } from "@/lib/weather/types";

/**
 * Builds a deterministic Open-Meteo-shaped forecast. Defaults describe a mild,
 * dry week; tests override individual hours via `hour(i, patch)`.
 */
export function makeForecast(opts: { startDate?: string; days?: number; utcOffsetSeconds?: number } = {}) {
  const startDate = opts.startDate ?? "2026-11-30";
  const days = opts.days ?? 7;
  const hours = days * 24;
  const base = new Date(`${startDate}T00:00Z`).getTime();
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
  const dayIso = (d: number) => new Date(base + d * 86400000).toISOString().slice(0, 10);

  const hourlyTime = Array.from({ length: hours }, (_, i) => iso(base + i * 3600000));
  const tempAt = (i: number) => 18 + 6 * Math.sin(((i % 24) - 9) / 24 * 2 * Math.PI);

  const forecast: Forecast = {
    latitude: 6.45,
    longitude: 3.39,
    timezone: "Africa/Lagos",
    timezone_abbreviation: "WAT",
    utc_offset_seconds: opts.utcOffsetSeconds ?? 3600,
    current: {
      time: `${startDate}T10:00`,
      temperature_2m: 21,
      relative_humidity_2m: 60,
      apparent_temperature: 21,
      is_day: 1,
      precipitation: 0,
      weather_code: 1,
      cloud_cover: 20,
      pressure_msl: 1013,
      wind_speed_10m: 12,
      wind_direction_10m: 225,
      wind_gusts_10m: 25,
      uv_index: 4,
      visibility: 24000,
      dew_point_2m: 13,
    },
    hourly: {
      time: hourlyTime,
      temperature_2m: hourlyTime.map((_, i) => tempAt(i)),
      apparent_temperature: hourlyTime.map((_, i) => tempAt(i)),
      precipitation_probability: hourlyTime.map(() => 5),
      precipitation: hourlyTime.map(() => 0),
      weather_code: hourlyTime.map(() => 1),
      is_day: hourlyTime.map((_, i) => (i % 24 >= 6 && i % 24 < 18 ? 1 : 0)),
      wind_speed_10m: hourlyTime.map(() => 12),
      wind_gusts_10m: hourlyTime.map(() => 25),
      uv_index: hourlyTime.map((_, i) => (i % 24 >= 7 && i % 24 <= 17 ? 4 : 0)),
    },
    daily: {
      time: Array.from({ length: days }, (_, d) => dayIso(d)),
      weather_code: Array.from({ length: days }, () => 1),
      temperature_2m_max: Array.from({ length: days }, () => 24),
      temperature_2m_min: Array.from({ length: days }, () => 12),
      apparent_temperature_max: Array.from({ length: days }, () => 24),
      apparent_temperature_min: Array.from({ length: days }, () => 12),
      sunrise: Array.from({ length: days }, (_, d) => `${dayIso(d)}T06:45`),
      sunset: Array.from({ length: days }, (_, d) => `${dayIso(d)}T18:30`),
      precipitation_sum: Array.from({ length: days }, () => 0),
      precipitation_probability_max: Array.from({ length: days }, () => 5),
      wind_speed_10m_max: Array.from({ length: days }, () => 15),
      wind_gusts_10m_max: Array.from({ length: days }, () => 30),
      uv_index_max: Array.from({ length: days }, () => 5),
    },
  };

  const idx = (t: string) => forecast.hourly.time.indexOf(t);
  return {
    forecast,
    /** Patch hourly values at a wall-clock time like "2026-11-30T14:00". */
    hour(t: string, patch: Partial<Record<keyof Forecast["hourly"], number>>) {
      const i = idx(t);
      if (i === -1) throw new Error(`No hour ${t}`);
      for (const [k, v] of Object.entries(patch)) {
        (forecast.hourly[k as keyof Forecast["hourly"]] as (number | null)[])[i] = v as number;
      }
      return this;
    },
  };
}
