/**
 * WMO weather interpretation codes, as used by Open-Meteo.
 * https://open-meteo.com/en/docs#weathervariables
 */

export type ConditionGroup =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "snow"
  | "storm";

interface CodeInfo {
  label: string;
  group: ConditionGroup;
}

const CODES: Record<number, CodeInfo> = {
  0: { label: "Clear sky", group: "clear" },
  1: { label: "Mainly clear", group: "clear" },
  2: { label: "Partly cloudy", group: "partly" },
  3: { label: "Overcast", group: "cloudy" },
  45: { label: "Fog", group: "fog" },
  48: { label: "Freezing fog", group: "fog" },
  51: { label: "Light drizzle", group: "drizzle" },
  53: { label: "Drizzle", group: "drizzle" },
  55: { label: "Heavy drizzle", group: "drizzle" },
  56: { label: "Light freezing drizzle", group: "drizzle" },
  57: { label: "Freezing drizzle", group: "drizzle" },
  61: { label: "Light rain", group: "rain" },
  63: { label: "Rain", group: "rain" },
  65: { label: "Heavy rain", group: "rain" },
  66: { label: "Light freezing rain", group: "rain" },
  67: { label: "Freezing rain", group: "rain" },
  71: { label: "Light snow", group: "snow" },
  73: { label: "Snow", group: "snow" },
  75: { label: "Heavy snow", group: "snow" },
  77: { label: "Snow grains", group: "snow" },
  80: { label: "Light showers", group: "rain" },
  81: { label: "Showers", group: "rain" },
  82: { label: "Violent showers", group: "rain" },
  85: { label: "Snow showers", group: "snow" },
  86: { label: "Heavy snow showers", group: "snow" },
  95: { label: "Thunderstorm", group: "storm" },
  96: { label: "Thunderstorm with hail", group: "storm" },
  99: { label: "Severe thunderstorm with hail", group: "storm" },
};

const UNKNOWN: CodeInfo = { label: "Unknown", group: "cloudy" };

export function describeCode(code: number): CodeInfo {
  return CODES[code] ?? UNKNOWN;
}

/** Codes that warrant a "severe weather" alert on their own. */
export const SEVERE_CODES = new Set([65, 67, 75, 82, 86, 95, 96, 99]);

export function isWet(code: number): boolean {
  const g = describeCode(code).group;
  return g === "rain" || g === "drizzle" || g === "storm" || g === "snow";
}
