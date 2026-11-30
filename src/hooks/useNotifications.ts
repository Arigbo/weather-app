"use client";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useCallback, useEffect, useRef, useState } from "react";
import { dailySummary, evaluateAlerts, filterByPrefs, isSummaryDue } from "@/lib/alerts";
import {
  deliverAlerts,
  disableNotifications,
  enableNotifications,
  notificationPermission,
  queryNotificationPermission,
  sendTestNotification,
  updateNotificationTarget,
  type NotifyItem,
} from "@/lib/notifications";
import { localNowIso } from "@/lib/time";
import type { Forecast } from "@/lib/weather/types";
import {
  activePlaceAtom,
  alertPrefsAtom,
  deliveryModeAtom,
  pushToastAtom,
  unitsAtom,
} from "@/state/atoms";

/** Settings-panel actions for turning notifications on/off and testing them. */
export function useNotificationControls() {
  const place = useAtomValue(activePlaceAtom);
  const units = useAtomValue(unitsAtom);
  const [prefs, setPrefs] = useAtom(alertPrefsAtom);
  const [mode, setMode] = useAtom(deliveryModeAtom);
  const toast = useSetAtom(pushToastAtom);
  const [busy, setBusy] = useState(false);
  const [permission, setPermission] = useState(notificationPermission);

  useEffect(() => {
    queryNotificationPermission().then(setPermission);
  }, []);

  const enable = useCallback(async () => {
    if (!place) {
      toast({ message: "Choose a location first.", tone: "error" });
      return;
    }
    setBusy(true);
    try {
      const m = await enableNotifications({ place, prefs: { ...prefs, enabled: true }, units });
      setPrefs({ enabled: true });
      setMode(m);
      toast({ message: "Weather notifications are on.", tone: "success" });
    } catch (err) {
      toast({ message: (err as Error).message, tone: "error" });
    } finally {
      setPermission(await queryNotificationPermission());
      setBusy(false);
    }
  }, [place, prefs, units, setPrefs, setMode, toast]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      await disableNotifications(place ? { place, prefs, units } : null);
    } finally {
      setPrefs({ enabled: false });
      setMode(null);
      setBusy(false);
    }
  }, [place, prefs, units, setPrefs, setMode]);

  const test = useCallback(async () => {
    if (!mode || !place) return;
    setBusy(true);
    try {
      toast({ message: await sendTestNotification(mode, place.name), tone: "success" });
    } catch (err) {
      toast({ message: (err as Error).message, tone: "error" });
    } finally {
      setBusy(false);
    }
  }, [mode, place, toast]);

  return { prefs, setPrefs, mode, enable, disable, test, busy, permission };
}

/**
 * Keeps notification delivery in sync with what the user is looking at:
 *  - pushes location / preference / unit changes to the service worker and server
 *  - while the tab is hidden, hands newly-due alerts to the service worker
 *    (skipped in push mode, where the server already does this)
 */
export function useNotificationSync(forecast: Forecast | undefined) {
  const place = useAtomValue(activePlaceAtom);
  const units = useAtomValue(unitsAtom);
  const [prefs, setPrefs] = useAtom(alertPrefsAtom);
  const [mode, setMode] = useAtom(deliveryModeAtom);
  const lastTarget = useRef<string>("");

  // Permission revoked in browser settings → reflect it rather than pretend.
  useEffect(() => {
    if (!prefs.enabled) return;
    queryNotificationPermission().then((p) => {
      if (p !== "granted") {
        setPrefs({ enabled: false });
        setMode(null);
      }
    });
  }, [prefs.enabled, setPrefs, setMode]);

  useEffect(() => {
    if (!prefs.enabled || !mode || !place) return;
    const key = JSON.stringify([place.id, prefs, units, mode]);
    if (key === lastTarget.current) return;
    lastTarget.current = key;
    updateNotificationTarget({ place, prefs, units }, mode).catch((err) =>
      console.warn("Couldn't update notification settings", err),
    );
  }, [place, prefs, units, mode]);

  useEffect(() => {
    if (!forecast || !place || !prefs.enabled || !mode || mode === "push") return;
    const check = () => {
      if (document.visibilityState !== "hidden") return;
      const nowIso = localNowIso(forecast.utc_offset_seconds);
      const items: NotifyItem[] = filterByPrefs(
        evaluateAlerts(forecast, { units, rainThreshold: prefs.rainThreshold, nowIso }),
        prefs,
      ).map((a) => ({
        tag: a.id,
        title: `${place.name}: ${a.title}`,
        body: a.body,
        severity: a.severity,
      }));
      if (prefs.dailySummary && isSummaryDue(nowIso, prefs.summaryHour)) {
        const s = dailySummary(forecast, units, nowIso);
        if (s) items.push({ tag: s.id, title: `${place.name} · ${s.title}`, body: s.body });
      }
      deliverAlerts(items).catch(() => {});
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [forecast, place, prefs, units, mode]);
}
