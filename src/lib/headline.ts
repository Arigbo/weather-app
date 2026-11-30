import { currentHourIndex, formatHour } from "./time";
import { formatTemp, type UnitSystem } from "./units";
import { describeCode, isWet } from "./weather/codes";
import type { Forecast } from "./weather/types";

/**
 * One plain-language sentence about what's coming — the thing most people
 * open a weather app to find out.
 */
export function headline(forecast: Forecast, units: UnitSystem, nowIso: string): string {
  const { hourly, current, daily } = forecast;
  const start = currentHourIndex(hourly.time, nowIso);
  const next = (n: number) => hourly.time.slice(start, start + n).map((_, k) => start + k);
  const wetNow = isWet(current.weather_code) && current.precipitation > 0;

  if (wetNow) {
    const dryAt = next(12).find((i) => (hourly.precipitation_probability[i] ?? 0) < 30 && !isWet(hourly.weather_code[i]));
    const what = describeCode(current.weather_code).label.toLowerCase();
    return dryAt !== undefined && dryAt !== start
      ? `${capitalize(what)} should ease around ${formatHour(hourly.time[dryAt])}.`
      : `${capitalize(what)} continuing for the next few hours.`;
  }

  const wetAt = next(12).find((i) => (hourly.precipitation_probability[i] ?? 0) >= 50);
  if (wetAt !== undefined) {
    const pop = hourly.precipitation_probability[wetAt];
    const kind = describeCode(hourly.weather_code[wetAt]).group === "snow" ? "Snow" : "Rain";
    const sameDay = hourly.time[wetAt].slice(0, 10) === nowIso.slice(0, 10);
    return `${kind} likely ${sameDay ? "" : "overnight "}around ${formatHour(hourly.time[wetAt])} (${pop}%).`;
  }

  const hour = Number(nowIso.slice(11, 13));
  if (hour >= 17) {
    const tomorrow = 1;
    if (daily.time[tomorrow]) {
      return `Tomorrow: ${describeCode(daily.weather_code[tomorrow]).label.toLowerCase()}, high of ${formatTemp(daily.temperature_2m_max[tomorrow], units)}.`;
    }
  }
  return `${describeCode(daily.weather_code[0]).label} today, with a high of ${formatTemp(daily.temperature_2m_max[0], units)}.`;
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
