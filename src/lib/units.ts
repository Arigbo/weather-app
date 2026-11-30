export type UnitSystem = "metric" | "imperial";

export function temp(celsius: number, units: UnitSystem): number {
  return Math.round(units === "imperial" ? (celsius * 9) / 5 + 32 : celsius);
}

export function formatTemp(celsius: number, units: UnitSystem): string {
  return `${temp(celsius, units)}°`;
}

export function formatWind(kmh: number, units: UnitSystem): string {
  return units === "imperial"
    ? `${Math.round(kmh * 0.621371)} mph`
    : `${Math.round(kmh)} km/h`;
}

export function formatPrecip(mm: number, units: UnitSystem): string {
  if (units === "imperial") {
    const inches = mm / 25.4;
    return `${inches < 0.1 && inches > 0 ? inches.toFixed(2) : inches.toFixed(1)} in`;
  }
  return `${mm < 1 && mm > 0 ? mm.toFixed(1) : Math.round(mm)} mm`;
}

export function formatVisibility(meters: number, units: UnitSystem): string {
  const value = units === "imperial" ? meters / 1609.344 : meters / 1000;
  const oneDecimal = Math.round(value * 10) / 10;
  const text = oneDecimal >= 10 ? String(Math.round(value)) : oneDecimal.toFixed(1);
  return `${text} ${units === "imperial" ? "mi" : "km"}`;
}

export function formatPressure(hpa: number, units: UnitSystem): string {
  return units === "imperial" ? `${(hpa * 0.02953).toFixed(2)} inHg` : `${Math.round(hpa)} hPa`;
}

const COMPASS = [
  "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
  "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
];

export function compassDirection(degrees: number): string {
  const idx = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS[idx];
}

export interface Band {
  label: string;
  /** 0–4 scale, low to extreme; drives colour. */
  level: 0 | 1 | 2 | 3 | 4;
}

export function uvBand(uv: number): Band {
  if (uv < 3) return { label: "Low", level: 0 };
  if (uv < 6) return { label: "Moderate", level: 1 };
  if (uv < 8) return { label: "High", level: 2 };
  if (uv < 11) return { label: "Very high", level: 3 };
  return { label: "Extreme", level: 4 };
}

export function aqiBand(aqi: number): Band {
  if (aqi <= 50) return { label: "Good", level: 0 };
  if (aqi <= 100) return { label: "Moderate", level: 1 };
  if (aqi <= 150) return { label: "Unhealthy for sensitive groups", level: 2 };
  if (aqi <= 200) return { label: "Unhealthy", level: 3 };
  return { label: "Very unhealthy", level: 4 };
}
