"use client";
import { useAtomValue } from "jotai";
import { Fragment } from "react";
import { LuClock, LuDroplet, LuSunrise, LuSunset } from "react-icons/lu";
import { currentHourIndex, formatClock, formatHour } from "@/lib/time";
import { formatTemp, type UnitSystem } from "@/lib/units";
import { describeCode } from "@/lib/weather/codes";
import type { Forecast } from "@/lib/weather/types";
import { hour12Atom } from "@/state/atoms";
import { Card } from "./ui";
import { WeatherIcon } from "./WeatherIcon";

const HOURS = 24;

export function HourlyForecast({
  forecast,
  units,
  nowIso,
}: {
  forecast: Forecast;
  units: UnitSystem;
  nowIso: string;
}) {
  const hour12 = useAtomValue(hour12Atom);
  const { hourly, daily } = forecast;
  const start = currentHourIndex(hourly.time, nowIso);
  const indices = hourly.time.slice(start, start + HOURS).map((_, k) => start + k);
  const sunEvents = [
    ...daily.sunrise.map((t) => ({ t, kind: "sunrise" as const })),
    ...daily.sunset.map((t) => ({ t, kind: "sunset" as const })),
  ];

  return (
    <Card title="Next 24 hours" icon={<LuClock />}>
      <ol className="no-scrollbar -mx-4 flex snap-x gap-1 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-5" aria-label="Hourly forecast">
        {indices.map((i, k) => {
          const t = hourly.time[i];
          const pop = hourly.precipitation_probability[i] ?? 0;
          // Sun events that happen inside this hour slot.
          const events = sunEvents.filter((e) => e.t.slice(0, 13) === t.slice(0, 13) && e.t >= nowIso.slice(0, 13));
          return (
            <Fragment key={t}>
              <li
                className="flex min-w-[3.75rem] snap-start flex-col items-center gap-2 rounded-2xl px-1 py-2.5"
                aria-label={`${k === 0 ? "Now" : formatHour(t, hour12)}: ${formatTemp(hourly.temperature_2m[i], units)}, ${describeCode(hourly.weather_code[i]).label}${pop >= 10 ? `, ${pop}% chance of precipitation` : ""}`}
              >
                <span className="text-xs font-medium text-ink-muted" aria-hidden>
                  {k === 0 ? "Now" : formatHour(t, hour12)}
                </span>
                <WeatherIcon code={hourly.weather_code[i]} isDay={!!hourly.is_day[i]} className="size-7" />
                <span className="text-base font-semibold text-ink tabular-nums" aria-hidden>
                  {formatTemp(hourly.temperature_2m[i], units)}
                </span>
                <span
                  aria-hidden
                  className={`flex h-4 items-center gap-0.5 text-[11px] font-medium text-sky-700 tabular-nums dark:text-sky-300 ${pop >= 10 ? "" : "invisible"}`}
                >
                  <LuDroplet className="size-3" />
                  {pop}%
                </span>
              </li>
              {events.map((e) => (
                <li
                  key={e.t}
                  className="flex min-w-[3.75rem] snap-start flex-col items-center gap-2 rounded-2xl bg-amber-400/10 px-1 py-2.5"
                >
                  <span className="text-xs font-medium text-ink-muted">{formatClock(e.t, hour12)}</span>
                  {e.kind === "sunrise" ? (
                    <LuSunrise aria-hidden className="size-7 text-amber-500" />
                  ) : (
                    <LuSunset aria-hidden className="size-7 text-orange-500" />
                  )}
                  <span className="text-xs font-semibold text-ink">{e.kind === "sunrise" ? "Sunrise" : "Sunset"}</span>
                  <span className="h-4" />
                </li>
              ))}
            </Fragment>
          );
        })}
      </ol>
    </Card>
  );
}
