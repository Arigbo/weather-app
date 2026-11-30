"use client";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { LuBellRing, LuCloudLightning, LuSun, LuThermometer, LuTriangleAlert, LuUmbrella, LuWind, LuX } from "react-icons/lu";
import type { IconType } from "react-icons";
import type { AlertKind, WeatherAlert } from "@/lib/alerts";
import { cn } from "@/lib/cn";
import { alertPrefsAtom, dismissedAlertsAtom, settingsOpenAtom } from "@/state/atoms";

const KIND_ICON: Record<AlertKind, IconType> = {
  rain: LuUmbrella,
  severe: LuCloudLightning,
  wind: LuWind,
  heat: LuThermometer,
  cold: LuThermometer,
  uv: LuSun,
};

const TONE = {
  severe: "border-red-500/30 bg-red-500/12 text-red-950 dark:text-red-100",
  warning: "border-amber-500/30 bg-amber-400/15 text-amber-950 dark:text-amber-100",
  info: "border-sky-500/25 bg-sky-400/12 text-sky-950 dark:text-sky-100",
} as const;

const ICON_TONE = {
  severe: "bg-red-500 text-white",
  warning: "bg-amber-500 text-white",
  info: "bg-sky-500 text-white",
} as const;

export function AlertsPanel({ alerts }: { alerts: WeatherAlert[] }) {
  const [dismissed, setDismissed] = useAtom(dismissedAlertsAtom);
  const prefs = useAtomValue(alertPrefsAtom);
  const openSettings = useSetAtom(settingsOpenAtom);
  const visible = alerts.filter((a) => !dismissed.includes(a.id));
  if (!visible.length) return null;

  return (
    <section aria-label="Weather alerts" className="space-y-2">
      <ul className="space-y-2" aria-live="polite">
        {visible.map((a) => {
          const Icon = a.severity === "severe" && a.kind !== "severe" ? LuTriangleAlert : KIND_ICON[a.kind];
          return (
            <li
              key={a.id}
              className={cn(
                "flex items-start gap-3 rounded-2xl border px-3 py-2.5 backdrop-blur-md animate-fade-up",
                TONE[a.severity],
              )}
            >
              <span className={cn("mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm", ICON_TONE[a.severity])}>
                <Icon aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{a.title}</p>
                <p className="text-[13px] leading-snug opacity-85">{a.body}</p>
              </div>
              <button
                type="button"
                aria-label={`Dismiss: ${a.title}`}
                onClick={() => setDismissed((d) => [...d, a.id])}
                className="rounded-full p-1.5 opacity-60 transition hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
              >
                <LuX />
              </button>
            </li>
          );
        })}
      </ul>
      {!prefs.enabled && (
        <button
          type="button"
          onClick={() => openSettings(true)}
          className="on-sky inline-flex items-center gap-1.5 px-1 text-sm font-medium underline-offset-4 hover:underline"
        >
          <LuBellRing aria-hidden /> Get alerts like these as notifications
        </button>
      )}
    </section>
  );
}
