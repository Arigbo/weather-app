"use client";
import { useAtomValue } from "jotai";
import type { ReactNode } from "react";
import {
  LuDroplets,
  LuEye,
  LuGauge,
  LuLeaf,
  LuNavigation2,
  LuSun,
  LuSunrise,
  LuUmbrella,
  LuWind,
} from "react-icons/lu";
import { cn } from "@/lib/cn";
import { formatClock, minutesBetween } from "@/lib/time";
import {
  aqiBand,
  compassDirection,
  formatPrecip,
  formatPressure,
  formatTemp,
  formatVisibility,
  formatWind,
  uvBand,
  type Band,
  type UnitSystem,
} from "@/lib/units";
import type { AirQuality, Forecast } from "@/lib/weather/types";
import { hour12Atom } from "@/state/atoms";
import { Card } from "./ui";

const LEVEL_TEXT = [
  "text-emerald-700 dark:text-emerald-300",
  "text-yellow-700 dark:text-yellow-300",
  "text-orange-700 dark:text-orange-300",
  "text-red-700 dark:text-red-300",
  "text-fuchsia-700 dark:text-fuchsia-300",
];

function Tile({
  title,
  icon,
  value,
  caption,
  children,
}: {
  title: string;
  icon: ReactNode;
  value: ReactNode;
  caption?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card title={title} icon={icon} className="flex flex-col">
      <p className="text-3xl font-light tracking-tight text-ink tabular-nums">{value}</p>
      {children}
      {caption && <p className="mt-auto pt-2 text-xs leading-relaxed text-ink-muted">{caption}</p>}
    </Card>
  );
}

/** Gradient scale with a marker, used for UV and AQI. */
function Scale({ position, gradient, label }: { position: number; gradient: string; label: string }) {
  return (
    <div className="relative mt-3 h-1.5 rounded-full" style={{ background: gradient }} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(position)}>
      <span
        className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-slate-900 shadow dark:border-slate-900 dark:bg-white"
        style={{ left: `${Math.min(100, Math.max(0, position))}%` }}
      />
    </div>
  );
}

function BandLabel({ band }: { band: Band }) {
  return <p className={cn("mt-0.5 text-sm font-medium", LEVEL_TEXT[band.level])}>{band.label}</p>;
}

export function DetailsGrid({
  forecast,
  air,
  units,
  nowIso,
}: {
  forecast: Forecast;
  air: AirQuality | undefined;
  units: UnitSystem;
  nowIso: string;
}) {
  const hour12 = useAtomValue(hour12Atom);
  const { current, daily } = forecast;
  const uv = current.uv_index ?? 0;
  const uvMax = daily.uv_index_max[0];
  const aqi = air?.current.us_aqi ?? null;

  const sunrise = daily.sunrise[0];
  const sunset = daily.sunset[0];
  const dayLength = minutesBetween(sunrise, sunset);
  const sunProgress = Math.min(1, Math.max(0, minutesBetween(sunrise, nowIso) / dayLength));
  const isUp = nowIso >= sunrise && nowIso <= sunset;
  const nextSun = !isUp && nowIso > sunset && daily.sunrise[1] ? daily.sunrise[1] : null;

  return (
    <section aria-label="Current conditions" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      <Tile
        title="UV index"
        icon={<LuSun />}
        value={Math.round(uv)}
        caption={uvMax !== null ? `Peaks at ${Math.round(uvMax)} today.${uvMax >= 6 ? " Use sun protection midday." : ""}` : undefined}
      >
        <BandLabel band={uvBand(uv)} />
        <Scale
          label="UV index"
          position={(uv / 11) * 100}
          gradient="linear-gradient(90deg,#22c55e,#eab308,#f97316,#ef4444,#a855f7)"
        />
      </Tile>

      <Tile
        title="Wind"
        icon={<LuWind />}
        value={formatWind(current.wind_speed_10m, units)}
        caption={`Gusts up to ${formatWind(current.wind_gusts_10m, units)}`}
      >
        <div className="mt-2 flex items-center gap-2 text-sm text-ink-soft">
          <span className="relative inline-flex size-8 items-center justify-center rounded-full border border-hairline">
            <LuNavigation2
              aria-hidden
              className="text-blue-600 dark:text-blue-300"
              // Meteorological direction is where wind comes *from*; the arrow shows where it blows.
              style={{ transform: `rotate(${current.wind_direction_10m + 180}deg)` }}
            />
          </span>
          From {compassDirection(current.wind_direction_10m)}
        </div>
      </Tile>

      <Tile
        title="Humidity"
        icon={<LuDroplets />}
        value={`${Math.round(current.relative_humidity_2m)}%`}
        caption={current.dew_point_2m !== undefined ? `Dew point is ${formatTemp(current.dew_point_2m, units)} right now.` : undefined}
      />

      <Tile
        title="Precipitation"
        icon={<LuUmbrella />}
        value={formatPrecip(daily.precipitation_sum[0], units)}
        caption={`Expected today · ${daily.precipitation_probability_max[0] ?? 0}% max chance`}
      />

      <Tile
        title={isUp ? "Sunset" : "Sunrise"}
        icon={<LuSunrise />}
        value={formatClock(isUp ? sunset : nextSun ?? sunrise, hour12)}
        caption={isUp ? `Sunrise was ${formatClock(sunrise, hour12)}` : `Sunset was ${formatClock(sunset, hour12)}`}
      >
        <svg viewBox="0 0 100 40" className="mt-2 h-10 w-full overflow-visible" aria-hidden>
          <path d="M4 38 Q50 -14 96 38" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" className="text-ink-muted opacity-60" />
          {isUp && (
            <circle
              cx={quadX(sunProgress)}
              cy={quadY(sunProgress)}
              r="4.5"
              className="fill-amber-400 stroke-white"
              strokeWidth="1.5"
            />
          )}
          <line x1="0" y1="38" x2="100" y2="38" stroke="currentColor" strokeWidth="1" className="text-ink-muted opacity-40" />
        </svg>
      </Tile>

      <Tile
        title="Air quality"
        icon={<LuLeaf />}
        value={aqi === null ? "—" : Math.round(aqi)}
        caption={
          air?.current.pm2_5 != null
            ? `US AQI · PM2.5 ${Math.round(air.current.pm2_5)} µg/m³`
            : aqi === null
              ? "Not available for this location"
              : "US AQI"
        }
      >
        {aqi !== null && (
          <>
            <BandLabel band={aqiBand(aqi)} />
            <Scale
              label="Air quality index"
              position={(aqi / 300) * 100}
              gradient="linear-gradient(90deg,#22c55e,#eab308 17%,#f97316 33%,#ef4444 50%,#a855f7 67%,#7f1d1d)"
            />
          </>
        )}
      </Tile>

      <Tile
        title="Visibility"
        icon={<LuEye />}
        value={current.visibility !== undefined ? formatVisibility(current.visibility, units) : "—"}
        caption={current.visibility !== undefined ? visibilityNote(current.visibility) : undefined}
      />

      <Tile title="Pressure" icon={<LuGauge />} value={formatPressure(current.pressure_msl, units)} caption="Sea level" />
    </section>
  );
}

// Point on the quadratic arc M4 38 Q50 -14 96 38 at parameter t.
function quadX(t: number) {
  return (1 - t) ** 2 * 4 + 2 * (1 - t) * t * 50 + t ** 2 * 96;
}
function quadY(t: number) {
  return (1 - t) ** 2 * 38 + 2 * (1 - t) * t * -14 + t ** 2 * 38;
}

function visibilityNote(m: number): string {
  if (m >= 10_000) return "Clear view.";
  if (m >= 4_000) return "Slight haze.";
  if (m >= 1_000) return "Reduced visibility.";
  return "Poor visibility. Drive with care.";
}
