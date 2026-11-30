"use client";
import { useAtom, useAtomValue } from "jotai";
import { useEffect, useMemo } from "react";
import { LuWifiOff } from "react-icons/lu";
import { geolocationGranted, getPosition } from "@/hooks/useLocate";
import { useNotificationSync } from "@/hooks/useNotifications";
import { useApplyTheme } from "@/hooks/useTheme";
import { useAirQuality, useForecast, useNow, useOnline } from "@/hooks/useWeather";
import { evaluateAlerts } from "@/lib/alerts";
import { cn } from "@/lib/cn";
import { registerServiceWorker } from "@/lib/notifications";
import { localNowIso, relativeTime } from "@/lib/time";
import { reverseGeocode } from "@/lib/weather/client";
import { temp } from "@/lib/units";
import { describeCode } from "@/lib/weather/codes";
import { activePlaceAtom, alertPrefsAtom, themeAtom, unitsAtom } from "@/state/atoms";
import { AlertsPanel } from "./AlertsPanel";
import { DailyForecast } from "./DailyForecast";
import { DetailsGrid } from "./DetailsGrid";
import { Hero } from "./Hero";
import { HourlyForecast } from "./HourlyForecast";
import { SavedPlaces } from "./SavedPlaces";
import { SettingsDialog } from "./SettingsDialog";
import { ErrorState, ForecastSkeleton } from "./States";
import { Toasts } from "./Toasts";
import { TopBar } from "./TopBar";
import { Welcome } from "./Welcome";

/** Distance in km between two coordinates (haversine). */
function km(aLat: number, aLon: number, bLat: number, bLon: number) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLon - aLon) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export default function WeatherApp() {
  useApplyTheme();
  const [place, setPlace] = useAtom(activePlaceAtom);
  const units = useAtomValue(unitsAtom);
  const prefs = useAtomValue(alertPrefsAtom);
  const theme = useAtomValue(themeAtom);
  const online = useOnline();
  const now = useNow();
  const forecast = useForecast(place, { background: prefs.enabled });
  const air = useAirQuality(place);
  useNotificationSync(forecast.data);

  useEffect(() => {
    registerServiceWorker();
  }, []);

  // Location: on first visit use the device position if already permitted
  // (never prompt unprompted); if the user follows "current location", keep it
  // up to date when they've moved.
  useEffect(() => {
    if (place && !place.isCurrent) return;
    let cancelled = false;
    (async () => {
      if (!(await geolocationGranted())) return;
      try {
        const pos = await getPosition();
        const { latitude, longitude } = pos.coords;
        if (place && km(place.latitude, place.longitude, latitude, longitude) < 3) return;
        const next = await reverseGeocode(latitude, longitude);
        if (!cancelled) setPlace(next);
      } catch {
        /* keep whatever we have */
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only on mount: this is a "where am I now?" check, not a watcher.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const data = forecast.data;
  const nowIso = data ? localNowIso(data.utc_offset_seconds, now) : "";
  const alerts = useMemo(
    () => (data ? evaluateAlerts(data, { units, rainThreshold: prefs.rainThreshold, nowIso }) : []),
    [data, units, prefs.rainThreshold, nowIso],
  );

  // Title reflects current conditions, handy for pinned tabs.
  useEffect(() => {
    document.title = data && place
      ? `${temp(data.current.temperature_2m, units)}° ${place.name} · Weather`
      : "Weather";
  }, [data, place, units]);

  const group = data ? describeCode(data.current.weather_code).group : "clear";
  const isDay = data ? !!data.current.is_day : true;
  const skyKey = `${group === "clear" ? "clear" : group}-${isDay ? "day" : "night"}`;
  const skyDark = theme === "dark" || !isDay || group === "storm" || group === "rain";

  return (
    <div className={cn("min-h-dvh", skyDark && "sky-dark")}>
      <div className="sky" data-sky={skyKey} aria-hidden />
      <TopBar showSearch={!!place} />

      <main className="mx-auto max-w-6xl space-y-4 px-4 pb-10">
        {!place ? (
          <Welcome />
        ) : (
          <>
            <SavedPlaces />
            {!online && data && (
              <p role="status" className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-ink">
                <LuWifiOff aria-hidden /> Offline. Showing the forecast from {relativeTime(forecast.dataUpdatedAt, now)}.
              </p>
            )}
            {online && forecast.isError && data && (
              <p role="status" className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm text-ink">
                Couldn't refresh. Showing the forecast from {relativeTime(forecast.dataUpdatedAt, now)}.
              </p>
            )}

            {forecast.isPending ? (
              <ForecastSkeleton />
            ) : !data ? (
              <ErrorState
                message={(forecast.error as Error)?.message ?? "Something went wrong."}
                offline={!online}
                onRetry={() => forecast.refetch()}
              />
            ) : (
              <>
                <AlertsPanel alerts={alerts} />
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                  <div className="min-w-0 space-y-4">
                    <Hero
                      place={place}
                      forecast={data}
                      units={units}
                      updatedAt={forecast.dataUpdatedAt}
                      refreshing={forecast.isFetching}
                      onRefresh={() => {
                        forecast.refetch();
                        air.refetch();
                      }}
                    />
                    <HourlyForecast forecast={data} units={units} nowIso={nowIso} />
                  </div>
                  <DailyForecast forecast={data} units={units} className="min-w-0 self-start" />
                </div>
                <DetailsGrid forecast={data} air={air.data} units={units} nowIso={nowIso} />
              </>
            )}
          </>
        )}
      </main>

      <footer className="on-sky mx-auto max-w-6xl px-4 pb-8 text-center text-xs opacity-80">
        Weather data by{" "}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline underline-offset-2">
          Open-Meteo.com
        </a>{" "}
        (CC BY 4.0)
        {place && (
          <>
            {" "}· {place.latitude.toFixed(2)}, {place.longitude.toFixed(2)}
          </>
        )}
      </footer>

      <SettingsDialog />
      <Toasts />
    </div>
  );
}
