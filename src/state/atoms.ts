import { atom } from "jotai";
import { atomWithStorage, createJSONStorage } from "jotai/utils";
import { DEFAULT_ALERT_PREFS, sanitizePrefs, type AlertPrefs } from "@/lib/alerts";
import type { DeliveryMode } from "@/lib/notifications";
import type { UnitSystem } from "@/lib/units";
import type { Place } from "@/lib/weather/types";

/**
 * Persisted user state. The app shell renders client-only (see page.tsx), so
 * reading localStorage synchronously on init is safe and avoids a flash of
 * defaults.
 */
function persisted<T>(key: string, initial: T) {
  return atomWithStorage<T>(key, initial, createJSONStorage<T>(() => localStorage), {
    getOnInit: true,
  });
}

function defaultUnits(): UnitSystem {
  if (typeof navigator === "undefined") return "metric";
  // Countries that use Fahrenheit day to day.
  return /^en-(US|LR)$|^my(-|$)/i.test(navigator.language) ? "imperial" : "metric";
}

export type ThemePreference = "system" | "light" | "dark";

export const activePlaceAtom = persisted<Place | null>("wx:place", null);
export const savedPlacesAtom = persisted<Place[]>("wx:saved", []);
export const recentPlacesAtom = persisted<Place[]>("wx:recent", []);
export const unitsAtom = persisted<UnitSystem>("wx:units", defaultUnits());
export const themeAtom = persisted<ThemePreference>("wx:theme", "system");
export const hour12Atom = persisted<boolean>("wx:hour12", true);

const rawAlertPrefsAtom = persisted<AlertPrefs>("wx:alerts", DEFAULT_ALERT_PREFS);
/** Sanitised on read so older/foreign stored shapes can't break the app. */
export const alertPrefsAtom = atom(
  (get) => sanitizePrefs(get(rawAlertPrefsAtom)),
  (get, set, update: Partial<AlertPrefs>) =>
    set(rawAlertPrefsAtom, sanitizePrefs({ ...get(rawAlertPrefsAtom), ...update })),
);

export const deliveryModeAtom = persisted<DeliveryMode | null>("wx:delivery", null);

/** UI-only state. */
export const settingsOpenAtom = atom(false);
export const dismissedAlertsAtom = atom<string[]>([]);

export interface Toast {
  id: number;
  message: string;
  tone?: "info" | "error" | "success";
}
export const toastsAtom = atom<Toast[]>([]);
let toastId = 0;
export const pushToastAtom = atom(null, (get, set, toast: Omit<Toast, "id">) => {
  const id = ++toastId;
  set(toastsAtom, [...get(toastsAtom), { ...toast, id }]);
  setTimeout(() => set(toastsAtom, (ts) => ts.filter((t) => t.id !== id)), 5000);
});

/** Make `place` active and remember it in recents (most recent first, max 6). */
export const selectPlaceAtom = atom(null, (get, set, place: Place) => {
  set(activePlaceAtom, place);
  if (!place.isCurrent) {
    const rest = get(recentPlacesAtom).filter((p) => p.id !== place.id);
    set(recentPlacesAtom, [place, ...rest].slice(0, 6));
  }
});

export const toggleSavedAtom = atom(null, (get, set, place: Place) => {
  const saved = get(savedPlacesAtom);
  set(
    savedPlacesAtom,
    saved.some((p) => p.id === place.id) ? saved.filter((p) => p.id !== place.id) : [...saved, place],
  );
});
