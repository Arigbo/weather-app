"use client";
import { useAtomValue, useSetAtom } from "jotai";
import { useForecast } from "@/hooks/useWeather";
import { cn } from "@/lib/cn";
import { formatTemp } from "@/lib/units";
import type { Place } from "@/lib/weather/types";
import { activePlaceAtom, savedPlacesAtom, selectPlaceAtom, unitsAtom } from "@/state/atoms";
import { WeatherIcon } from "./WeatherIcon";

/** Quick switcher for starred places, each showing its live temperature. */
export function SavedPlaces() {
  const saved = useAtomValue(savedPlacesAtom);
  const active = useAtomValue(activePlaceAtom);
  if (saved.length === 0 || (saved.length === 1 && saved[0].id === active?.id)) return null;
  return (
    <nav aria-label="Saved places" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5">
      {saved.map((p) => (
        <Chip key={p.id} place={p} active={p.id === active?.id} />
      ))}
    </nav>
  );
}

function Chip({ place, active }: { place: Place; active: boolean }) {
  const { data } = useForecast(place);
  const units = useAtomValue(unitsAtom);
  const select = useSetAtom(selectPlaceAtom);
  return (
    <button
      type="button"
      aria-current={active ? "location" : undefined}
      onClick={() => select(place)}
      className={cn(
        "glass inline-flex shrink-0 items-center gap-2 rounded-full py-1.5 pr-3.5 pl-2.5 text-sm font-medium text-ink transition hover:brightness-105",
        active && "ring-2 ring-blue-500/70",
      )}
    >
      {data ? (
        <WeatherIcon code={data.current.weather_code} isDay={!!data.current.is_day} className="size-5" />
      ) : (
        <span className="skeleton size-5 rounded-full" />
      )}
      {place.name}
      {data && <span className="text-ink-muted tabular-nums">{formatTemp(data.current.temperature_2m, units)}</span>}
    </button>
  );
}
