import type { AirQuality, Forecast, GeocodingResult, Place } from "./types";

/**
 * Thin, isomorphic wrappers around Open-Meteo (https://open-meteo.com).
 * No API key is required, so these run in the browser, in route handlers and
 * in the push cron alike.
 */

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const AIR_QUALITY_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const REVERSE_GEOCODING_URL = "https://api.bigdatacloud.net/data/reverse-geocode-client";

const CURRENT_FIELDS = [
  "temperature_2m",
  "relative_humidity_2m",
  "apparent_temperature",
  "is_day",
  "precipitation",
  "weather_code",
  "cloud_cover",
  "pressure_msl",
  "wind_speed_10m",
  "wind_direction_10m",
  "wind_gusts_10m",
  "uv_index",
  "visibility",
  "dew_point_2m",
];

const HOURLY_FIELDS = [
  "temperature_2m",
  "apparent_temperature",
  "precipitation_probability",
  "precipitation",
  "weather_code",
  "is_day",
  "wind_speed_10m",
  "wind_gusts_10m",
  "uv_index",
];

const DAILY_FIELDS = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "apparent_temperature_max",
  "apparent_temperature_min",
  "sunrise",
  "sunset",
  "precipitation_sum",
  "precipitation_probability_max",
  "wind_speed_10m_max",
  "wind_gusts_10m_max",
  "uv_index_max",
];

export const FORECAST_DAYS = 7;

export class WeatherApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "WeatherApiError";
  }
}

async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new WeatherApiError("Couldn't reach the weather service. Check your connection.");
  }
  if (!res.ok) {
    let reason = res.statusText;
    try {
      const body = (await res.json()) as { reason?: string };
      if (body?.reason) reason = body.reason;
    } catch {
      /* body was not JSON */
    }
    throw new WeatherApiError(`Weather service error (${res.status}): ${reason}`, res.status);
  }
  return (await res.json()) as T;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

export function forecastUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({
    latitude: String(round(latitude)),
    longitude: String(round(longitude)),
    current: CURRENT_FIELDS.join(","),
    hourly: HOURLY_FIELDS.join(","),
    daily: DAILY_FIELDS.join(","),
    timezone: "auto",
    forecast_days: String(FORECAST_DAYS),
  });
  return `${FORECAST_URL}?${params}`;
}

export function fetchForecast(
  latitude: number,
  longitude: number,
  init?: RequestInit,
): Promise<Forecast> {
  return getJson<Forecast>(forecastUrl(latitude, longitude), init);
}

export function fetchAirQuality(
  latitude: number,
  longitude: number,
  init?: RequestInit,
): Promise<AirQuality> {
  const params = new URLSearchParams({
    latitude: String(round(latitude)),
    longitude: String(round(longitude)),
    current: "us_aqi,pm2_5,pm10",
    timezone: "auto",
  });
  return getJson<AirQuality>(`${AIR_QUALITY_URL}?${params}`, init);
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const params = new URLSearchParams({
    name: query.trim(),
    count: "8",
    language: "en",
    format: "json",
  });
  const data = await getJson<{ results?: GeocodingResult[] }>(`${GEOCODING_URL}?${params}`, {
    signal,
  });
  return (data.results ?? []).map(geocodingToPlace);
}

export function geocodingToPlace(r: GeocodingResult): Place {
  return {
    id: placeKey(r.latitude, r.longitude),
    name: r.name,
    region: r.admin1 && r.admin1 !== r.name ? r.admin1 : undefined,
    country: r.country,
    countryCode: r.country_code,
    latitude: r.latitude,
    longitude: r.longitude,
  };
}

/**
 * Best-effort name for device coordinates. Falls back to "Current location"
 * — the forecast itself only needs the coordinates.
 */
export async function reverseGeocode(latitude: number, longitude: number): Promise<Place> {
  const fallback: Place = {
    id: placeKey(latitude, longitude),
    name: "Current location",
    latitude,
    longitude,
    isCurrent: true,
  };
  try {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      localityLanguage: "en",
    });
    const data = await getJson<{
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
      countryCode?: string;
    }>(`${REVERSE_GEOCODING_URL}?${params}`);
    const name = data.city || data.locality;
    if (!name) return fallback;
    return {
      ...fallback,
      name,
      region: data.principalSubdivision && data.principalSubdivision !== name ? data.principalSubdivision : undefined,
      country: data.countryName,
      countryCode: data.countryCode,
    };
  } catch {
    return fallback;
  }
}

/** ~110 m precision: close enough that nearby lookups share a cache entry. */
export function placeKey(latitude: number, longitude: number): string {
  return `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
}

export function describePlace(place: Pick<Place, "region" | "country">): string {
  return [place.region, place.country].filter(Boolean).join(", ");
}
