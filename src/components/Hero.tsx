"use client";
import { useAtomValue, useSetAtom } from "jotai";
import { LuLocateFixed, LuRefreshCw, LuStar } from "react-icons/lu";
import { useNow } from "@/hooks/useWeather";
import { cn } from "@/lib/cn";
import { formatClock, formatLongDate, localNowIso, relativeTime } from "@/lib/time";
import { formatTemp, type UnitSystem } from "@/lib/units";
import { describePlace } from "@/lib/weather/client";
import { describeCode } from "@/lib/weather/codes";
import type { Forecast, Place } from "@/lib/weather/types";
import { hour12Atom, savedPlacesAtom, toggleSavedAtom } from "@/state/atoms";
import { headline } from "@/lib/headline";
import { IconButton } from "./ui";
import { WeatherIcon } from "./WeatherIcon";

export function Hero({
  place,
  forecast,
  units,
  updatedAt,
  refreshing,
  onRefresh,
}: {
  place: Place;
  forecast: Forecast;
  units: UnitSystem;
  updatedAt: number;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const now = useNow(30_000);
  const hour12 = useAtomValue(hour12Atom);
  const saved = useAtomValue(savedPlacesAtom);
  const toggleSaved = useSetAtom(toggleSavedAtom);
  const isSaved = saved.some((p) => p.id === place.id);
  const { current, daily } = forecast;
  const { label } = describeCode(current.weather_code);
  const localNow = localNowIso(forecast.utc_offset_seconds, now);
  const sub = describePlace(place);

  return (
    <section aria-labelledby="hero-place" className="glass relative overflow-hidden rounded-[2rem] p-5 sm:p-7 animate-fade-up">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 id="hero-place" className="flex items-center gap-2 truncate text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {place.isCurrent && <LuLocateFixed aria-label="Current location" className="shrink-0 text-lg text-blue-600 dark:text-blue-300" />}
            <span className="truncate">{place.name}</span>
          </h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            {sub && <>{sub} · </>}
            <time dateTime={localNow}>
              {formatLongDate(localNow)}, {formatClock(localNow, hour12)}
            </time>
          </p>
        </div>
        <IconButton
          label={isSaved ? `Remove ${place.name} from saved places` : `Save ${place.name}`}
          aria-pressed={isSaved}
          active={isSaved}
          onClick={() => toggleSaved(place)}
        >
          <LuStar className={cn(isSaved && "fill-current")} />
        </IconButton>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-4">
          <WeatherIcon code={current.weather_code} isDay={!!current.is_day} className="size-20 sm:size-24" />
          <p className="text-[5.5rem] leading-none font-extralight tracking-tighter text-ink tabular-nums sm:text-[6.5rem]">
            {formatTemp(current.temperature_2m, units)}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-lg font-medium text-ink">{label}</p>
          <p className="text-sm text-ink-soft">
            Feels like {formatTemp(current.apparent_temperature, units)}
          </p>
          <p className="text-sm text-ink-soft tabular-nums">
            <span className="sr-only">High </span>
            <span aria-hidden>H </span>
            {formatTemp(daily.temperature_2m_max[0], units)}
            <span className="mx-1.5 text-ink-muted" aria-hidden>·</span>
            <span className="sr-only">Low </span>
            <span aria-hidden>L </span>
            {formatTemp(daily.temperature_2m_min[0], units)}
          </p>
        </div>
      </div>

      <p className="mt-5 text-base text-ink-soft">{headline(forecast, units, localNow)}</p>

      <div className="mt-4 flex items-center gap-1 text-xs text-ink-muted">
        <span>Updated {relativeTime(updatedAt, now)}</span>
        <IconButton label="Refresh forecast" onClick={onRefresh} disabled={refreshing} className="size-7 text-sm">
          <LuRefreshCw className={cn(refreshing && "animate-spin")} />
        </IconButton>
      </div>
    </section>
  );
}
