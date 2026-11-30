"use client";
import { useSetAtom } from "jotai";
import { LuCloudSun, LuLocateFixed } from "react-icons/lu";
import { useLocate } from "@/hooks/useLocate";
import { placeKey } from "@/lib/weather/client";
import type { Place } from "@/lib/weather/types";
import { selectPlaceAtom } from "@/state/atoms";
import { SearchCombobox } from "./SearchCombobox";
import { Button, Spinner } from "./ui";

const SUGGESTIONS: Omit<Place, "id">[] = [
  { name: "Lagos", country: "Nigeria", countryCode: "NG", latitude: 6.4541, longitude: 3.3947 },
  { name: "London", country: "United Kingdom", countryCode: "GB", latitude: 51.5085, longitude: -0.1257 },
  { name: "New York", region: "New York", country: "United States", countryCode: "US", latitude: 40.7143, longitude: -74.006 },
  { name: "New Delhi", country: "India", countryCode: "IN", latitude: 28.6358, longitude: 77.2245 },
  { name: "Tokyo", country: "Japan", countryCode: "JP", latitude: 35.6895, longitude: 139.6917 },
];

export function Welcome() {
  const { locate, locating } = useLocate();
  const select = useSetAtom(selectPlaceAtom);
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-lg flex-col justify-center px-4 py-10">
      <div className="glass rounded-[2rem] p-6 text-center sm:p-8 animate-fade-up">
        <LuCloudSun aria-hidden className="mx-auto size-16 text-amber-500 dark:text-amber-300" />
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Weather for where you are</h1>
        <p className="mt-2 text-ink-soft">
          Hour-by-hour and 7-day forecasts, plus alerts before the rain arrives.
        </p>
        <Button onClick={locate} disabled={locating} className="mt-6 h-12 w-full text-base">
          {locating ? <Spinner /> : <LuLocateFixed aria-hidden />}
          {locating ? "Finding you…" : "Use my location"}
        </Button>
        <div className="my-4 flex items-center gap-3 text-xs text-ink-muted">
          <span className="h-px flex-1 bg-current opacity-20" /> or <span className="h-px flex-1 bg-current opacity-20" />
        </div>
        <SearchCombobox size="lg" className="text-left" />
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.name}
              type="button"
              onClick={() => select({ ...s, id: placeKey(s.latitude, s.longitude) })}
              className="rounded-full border border-hairline px-3 py-1 text-sm text-ink-soft transition hover:bg-black/5 dark:hover:bg-white/10"
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
