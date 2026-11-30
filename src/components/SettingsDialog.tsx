"use client";
import { useAtom, useAtomValue } from "jotai";
import { useEffect, useRef } from "react";
import { LuBell, LuBellOff, LuSend, LuX } from "react-icons/lu";
import { useNotificationControls } from "@/hooks/useNotifications";
import { needsHomeScreenInstall, type DeliveryMode } from "@/lib/notifications";
import { activePlaceAtom, hour12Atom, settingsOpenAtom, themeAtom, unitsAtom } from "@/state/atoms";
import { Button, Segmented, Spinner, Switch } from "./ui";

const MODE_COPY: Record<DeliveryMode, { label: string; detail: string }> = {
  push: {
    label: "Push notifications",
    detail: "Delivered by the server, even when the app is closed.",
  },
  background: {
    label: "Background checks",
    detail: "Your device checks about once an hour while the app is installed.",
  },
  foreground: {
    label: "While the app is open",
    detail: "Alerts arrive while this app is open in a tab, even a background tab. Install the app for background checks.",
  },
};

function formatHourOption(h: number) {
  return new Date(Date.UTC(2000, 0, 1, h)).toLocaleTimeString("en-US", { hour: "numeric", timeZone: "UTC" });
}

export function SettingsDialog() {
  const [open, setOpen] = useAtom(settingsOpenAtom);
  const [units, setUnits] = useAtom(unitsAtom);
  const [theme, setTheme] = useAtom(themeAtom);
  const [hour12, setHour12] = useAtom(hour12Atom);
  const place = useAtomValue(activePlaceAtom);
  const { prefs, setPrefs, mode, enable, disable, test, busy, permission } = useNotificationControls();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const on = prefs.enabled && !!mode;

  return (
    <dialog
      ref={ref}
      onClose={() => setOpen(false)}
      onClick={(e) => e.target === ref.current && setOpen(false)}
      aria-labelledby="settings-title"
      className="glass-strong m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-3xl p-0 text-ink backdrop:bg-slate-950/40 backdrop:backdrop-blur-sm sm:m-auto sm:max-w-lg sm:rounded-3xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-hairline bg-[var(--glass-strong)] px-5 py-4">
        <h2 id="settings-title" className="text-lg font-semibold">Settings</h2>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Close settings"
          className="rounded-full p-2 text-ink-muted hover:bg-black/5 hover:text-ink dark:hover:bg-white/10"
        >
          <LuX />
        </button>
      </div>

      <div className="space-y-6 px-5 py-5">
        <section className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">Display</h3>
          <Row label="Units">
            <Segmented
              label="Units"
              value={units}
              onChange={setUnits}
              options={[
                { value: "metric", label: "°C, km/h" },
                { value: "imperial", label: "°F, mph" },
              ]}
            />
          </Row>
          <Row label="Clock">
            <Segmented
              label="Clock format"
              value={hour12 ? "12" : "24"}
              onChange={(v) => setHour12(v === "12")}
              options={[
                { value: "12", label: "12-hour" },
                { value: "24", label: "24-hour" },
              ]}
            />
          </Row>
          <Row label="Theme">
            <Segmented
              label="Theme"
              value={theme}
              onChange={setTheme}
              options={[
                { value: "system", label: "Auto" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </Row>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">Notifications</h3>

          <div className="rounded-2xl border border-hairline p-4">
            <div className="flex items-start gap-3">
              <span
                className={`inline-flex size-10 shrink-0 items-center justify-center rounded-full ${on ? "bg-blue-600 text-white" : "bg-black/5 text-ink-muted dark:bg-white/10"}`}
              >
                {on ? <LuBell aria-hidden /> : <LuBellOff aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{on ? MODE_COPY[mode!].label : "Weather alerts"}</p>
                <p className="mt-0.5 text-sm text-ink-muted">
                  {on
                    ? `${MODE_COPY[mode!].detail} Alerts are for ${place?.name ?? "your selected place"}.`
                    : `Rain, storms, extreme temperatures and an optional morning summary for ${place?.name ?? "your selected place"}.`}
                </p>
                {permission === "denied" && (
                  <p className="mt-2 text-sm text-red-700 dark:text-red-300">
                    Notifications are blocked for this site. Allow them in your browser's site settings, then try again.
                  </p>
                )}
                {!on && permission === "unsupported" && needsHomeScreenInstall() && (
                  <p className="mt-2 text-sm text-ink-soft">
                    On iPhone and iPad: tap Share → <b>Add to Home Screen</b>, open the app from there, then turn this on.
                  </p>
                )}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {on ? (
                <>
                  <Button variant="secondary" onClick={test} disabled={busy}>
                    {busy ? <Spinner /> : <LuSend aria-hidden />} Send test
                  </Button>
                  <Button variant="ghost" onClick={disable} disabled={busy}>
                    Turn off
                  </Button>
                </>
              ) : (
                <Button onClick={enable} disabled={busy || !place}>
                  {busy ? <Spinner /> : <LuBell aria-hidden />} Turn on notifications
                </Button>
              )}
            </div>
          </div>

          <div className="divide-hairline divide-y px-1">
            <Switch
              label="Rain and snow"
              description="When precipitation is likely in the next 6 hours."
              checked={prefs.rain}
              onChange={(rain) => setPrefs({ rain })}
            />
            {prefs.rain && (
              <Row label="Notify when chance is at least" className="py-2.5">
                <select
                  value={prefs.rainThreshold}
                  onChange={(e) => setPrefs({ rainThreshold: Number(e.target.value) })}
                  className="rounded-lg border border-hairline bg-transparent px-2 py-1 text-sm"
                  aria-label="Rain chance threshold"
                >
                  {[40, 50, 60, 70, 80, 90].map((v) => (
                    <option key={v} value={v}>{v}%</option>
                  ))}
                </select>
              </Row>
            )}
            <Switch
              label="Severe weather"
              description="Thunderstorms, heavy rain or snow, and damaging wind gusts."
              checked={prefs.severe}
              onChange={(severe) => setPrefs({ severe })}
            />
            <Switch
              label="Extreme temperatures"
              description="Dangerous heat or cold, based on how it feels."
              checked={prefs.temperature}
              onChange={(temperature) => setPrefs({ temperature })}
            />
            <Switch
              label="High UV"
              description="Days when the UV index reaches 8 or more."
              checked={prefs.uv}
              onChange={(uv) => setPrefs({ uv })}
            />
            <Switch
              label="Daily summary"
              description="A short forecast for the day ahead."
              checked={prefs.dailySummary}
              onChange={(dailySummary) => setPrefs({ dailySummary })}
            />
            {prefs.dailySummary && (
              <Row label="Send at (local time)" className="py-2.5">
                <select
                  value={prefs.summaryHour}
                  onChange={(e) => setPrefs({ summaryHour: Number(e.target.value) })}
                  className="rounded-lg border border-hairline bg-transparent px-2 py-1 text-sm"
                  aria-label="Daily summary time"
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>{formatHourOption(h)}</option>
                  ))}
                </select>
              </Row>
            )}
          </div>
        </section>

        <p className="text-xs text-ink-muted">
          Forecast data by{" "}
          <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
          . Your places and settings stay on this device.
          {mode === "push" && " For push alerts, your selected place and alert settings are stored on the server."}
        </p>
      </div>
    </dialog>
  );
}

function Row({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 ${className ?? ""}`}>
      <span className="text-sm font-medium">{label}</span>
      {children}
    </div>
  );
}
