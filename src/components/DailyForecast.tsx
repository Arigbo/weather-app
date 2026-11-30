"use client";
import { useAtomValue } from "jotai";
import { useState } from "react";
import { LuCalendarDays, LuChevronDown, LuDroplet } from "react-icons/lu";
import { cn } from "@/lib/cn";
import { formatClock, formatShortDate, formatWeekday } from "@/lib/time";
import { formatPrecip, formatTemp, formatWind, uvBand, type UnitSystem } from "@/lib/units";
import { describeCode } from "@/lib/weather/codes";
import type { Forecast } from "@/lib/weather/types";
import { hour12Atom } from "@/state/atoms";
import { Card } from "./ui";
import { WeatherIcon } from "./WeatherIcon";

/** Temperature → colour stop, so a week's bars read as "cold" → "hot" at a glance. */
export function tempColor(c: number): string {
  const stops: [number, string][] = [
    [-15, "#6366f1"],
    [0, "#38bdf8"],
    [10, "#2dd4bf"],
    [18, "#a3e635"],
    [24, "#facc15"],
    [30, "#fb923c"],
    [38, "#ef4444"],
  ];
  for (let i = stops.length - 1; i >= 0; i--) if (c >= stops[i][0]) return stops[i][1];
  return stops[0][1];
}

export function DailyForecast({
  forecast,
  units,
  className,
}: {
  forecast: Forecast;
  units: UnitSystem;
  className?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const hour12 = useAtomValue(hour12Atom);
  const { daily, current } = forecast;
  const weekMin = Math.min(...daily.temperature_2m_min);
  const weekMax = Math.max(...daily.temperature_2m_max);
  const span = Math.max(1, weekMax - weekMin);
  const pct = (c: number) => ((c - weekMin) / span) * 100;

  return (
    <Card title={`${daily.time.length}-day forecast`} icon={<LuCalendarDays />} className={className}>
      <ul className="divide-hairline divide-y">
        {daily.time.map((day, i) => {
          const min = daily.temperature_2m_min[i];
          const max = daily.temperature_2m_max[i];
          const pop = daily.precipitation_probability_max[i] ?? 0;
          const expanded = open === day;
          const uv = daily.uv_index_max[i];
          const name = i === 0 ? "Today" : formatWeekday(day);
          return (
            <li key={day}>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`day-${day}`}
                onClick={() => setOpen(expanded ? null : day)}
                className="grid w-full grid-cols-[3.25rem_2.25rem_2.5rem_1fr_2.5rem_1rem] items-center gap-2 rounded-xl py-2.5 text-left transition hover:bg-black/[0.03] sm:grid-cols-[4.5rem_2.5rem_3rem_1fr_2.75rem_1rem] dark:hover:bg-white/5"
              >
                <span className="text-sm font-medium text-ink">
                  {name}
                  <span className="sr-only">
                    , {describeCode(daily.weather_code[i]).label}, low {formatTemp(min, units)}, high {formatTemp(max, units)}
                    {pop >= 20 && `, ${pop}% chance of precipitation`}
                  </span>
                </span>
                <WeatherIcon code={daily.weather_code[i]} className="size-6 justify-self-center" />
                <span aria-hidden className="text-right text-[11px] font-medium text-sky-700 tabular-nums dark:text-sky-300">
                  {pop >= 20 && (
                    <span className="inline-flex items-center gap-0.5">
                      <LuDroplet className="size-3" />
                      {pop}%
                    </span>
                  )}
                </span>
                <span aria-hidden className="flex items-center gap-2">
                  <span className="w-8 text-right text-sm text-ink-muted tabular-nums">{formatTemp(min, units)}</span>
                  <span className="relative h-1.5 flex-1 rounded-full bg-black/10 dark:bg-white/10">
                    <span
                      className="absolute inset-y-0 rounded-full"
                      style={{
                        left: `${pct(min)}%`,
                        width: `${Math.max(4, pct(max) - pct(min))}%`,
                        background: `linear-gradient(90deg, ${tempColor(min)}, ${tempColor(max)})`,
                      }}
                    />
                    {i === 0 && (
                      <span
                        className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-slate-900 shadow dark:border-slate-900 dark:bg-white"
                        style={{ left: `${Math.min(100, Math.max(0, pct(current.temperature_2m)))}%` }}
                      />
                    )}
                  </span>
                </span>
                <span aria-hidden className="text-sm font-semibold text-ink tabular-nums">{formatTemp(max, units)}</span>
                <LuChevronDown aria-hidden className={cn("text-ink-muted transition-transform", expanded && "rotate-180")} />
              </button>
              {expanded && (
                <dl
                  id={`day-${day}`}
                  className="mb-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl bg-black/[0.03] p-3 text-sm sm:grid-cols-3 dark:bg-white/5 animate-fade-up"
                >
                  <Stat label="Date" value={formatShortDate(day)} />
                  <Stat label="Conditions" value={describeCode(daily.weather_code[i]).label} />
                  <Stat
                    label="Feels like"
                    value={`${formatTemp(daily.apparent_temperature_min[i], units)} – ${formatTemp(daily.apparent_temperature_max[i], units)}`}
                  />
                  <Stat label="Precipitation" value={`${formatPrecip(daily.precipitation_sum[i], units)} · ${pop}%`} />
                  <Stat label="Wind" value={`${formatWind(daily.wind_speed_10m_max[i], units)} (gusts ${formatWind(daily.wind_gusts_10m_max[i], units)})`} />
                  <Stat label="UV index" value={uv === null ? "—" : `${Math.round(uv)} · ${uvBand(uv).label}`} />
                  <Stat label="Sunrise" value={formatClock(daily.sunrise[i], hour12)} />
                  <Stat label="Sunset" value={formatClock(daily.sunset[i], hour12)} />
                </dl>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
    </div>
  );
}
