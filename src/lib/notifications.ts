import type { AlertPrefs } from "./alerts";
import type { UnitSystem } from "./units";
import type { Place } from "./weather/types";

/**
 * How alerts reach the user, best first:
 *  - push:       server Web Push; works with the app closed (needs VAPID + storage on the server)
 *  - background: Periodic Background Sync; installed PWAs on Chromium, roughly hourly
 *  - foreground: checks run while the app is open in a tab (even a background tab)
 */
export type DeliveryMode = "push" | "background" | "foreground";

export interface NotifyItem {
  tag: string;
  title: string;
  body: string;
  severity?: "info" | "warning" | "severe";
  url?: string;
}

interface PeriodicSyncManager {
  register(tag: string, options?: { minInterval: number }): Promise<void>;
  unregister(tag: string): Promise<void>;
}
type RegistrationWithSync = ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager };

const PERIODIC_TAG = "weather-alerts";

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator;
}

export type PermissionStatus = NotificationPermission | "unsupported";

export function notificationPermission(): PermissionStatus {
  return notificationsSupported() ? Notification.permission : "unsupported";
}

/**
 * Prefer the Permissions API: it tracks changes made in site settings and
 * agrees with `requestPermission()` in browsers where `Notification.permission`
 * lags behind (e.g. some embedded and headless Chromium builds).
 */
export async function queryNotificationPermission(): Promise<PermissionStatus> {
  if (!notificationsSupported()) return "unsupported";
  try {
    const status = await navigator.permissions.query({ name: "notifications" });
    return status.state === "prompt" ? "default" : status.state;
  } catch {
    return Notification.permission;
  }
}

/** iOS only allows web notifications for apps added to the Home Screen. */
export function needsHomeScreenInstall(): boolean {
  if (typeof window === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  const dev = process.env.NODE_ENV !== "production";
  try {
    return await navigator.serviceWorker.register(dev ? "/sw.js?dev=1" : "/sw.js", { scope: "/" });
  } catch (err) {
    console.warn("Service worker registration failed", err);
    return null;
  }
}

async function readyRegistration(): Promise<RegistrationWithSync> {
  await registerServiceWorker();
  return (await navigator.serviceWorker.ready) as RegistrationWithSync;
}

async function postToWorker(message: unknown) {
  const reg = await readyRegistration();
  (reg.active ?? navigator.serviceWorker.controller)?.postMessage(message);
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export interface NotificationTarget {
  place: Place;
  prefs: AlertPrefs;
  units: UnitSystem;
}

async function saveServerSubscription(sub: PushSubscription, target: NotificationTarget) {
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      subscription: sub.toJSON(),
      place: {
        name: target.place.name,
        latitude: target.place.latitude,
        longitude: target.place.longitude,
      },
      prefs: { ...target.prefs, enabled: true },
      units: target.units,
    }),
  });
  if (!res.ok) throw new Error(`Subscribe failed (${res.status})`);
}

async function tryServerPush(reg: ServiceWorkerRegistration, target: NotificationTarget): Promise<boolean> {
  if (!("pushManager" in reg)) return false;
  const res = await fetch("/api/push");
  if (!res.ok) return false;
  const { enabled, publicKey } = (await res.json()) as { enabled: boolean; publicKey: string | null };
  if (!enabled || !publicKey) return false;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));
  await saveServerSubscription(sub, target);
  return true;
}

async function tryPeriodicSync(reg: RegistrationWithSync): Promise<boolean> {
  if (!reg.periodicSync) return false;
  try {
    const status = await navigator.permissions.query({
      name: "periodic-background-sync" as PermissionName,
    });
    if (status.state !== "granted") return false;
    await reg.periodicSync.register(PERIODIC_TAG, { minInterval: 60 * 60 * 1000 });
    return true;
  } catch {
    return false;
  }
}

async function sendWorkerConfig(target: NotificationTarget, enabled: boolean, mode: DeliveryMode | null) {
  await postToWorker({
    type: "config",
    config: {
      enabled,
      mode,
      latitude: target.place.latitude,
      longitude: target.place.longitude,
      placeName: target.place.name,
      prefs: target.prefs,
      units: target.units,
    },
  });
}

export class NotificationSetupError extends Error {}

/** Ask permission and set up the best delivery path this browser + server support. */
export async function enableNotifications(target: NotificationTarget): Promise<DeliveryMode> {
  if (!notificationsSupported()) {
    throw new NotificationSetupError(
      needsHomeScreenInstall()
        ? "On iPhone and iPad, add this app to your Home Screen first (Share → Add to Home Screen), then turn on notifications from there."
        : "This browser doesn't support notifications.",
    );
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new NotificationSetupError(
      permission === "denied"
        ? "Notifications are blocked for this site. Allow them in your browser's site settings, then try again."
        : "Notification permission was dismissed.",
    );
  }
  const reg = await readyRegistration();
  let mode: DeliveryMode = "foreground";
  try {
    if (await tryServerPush(reg, target)) mode = "push";
  } catch (err) {
    console.warn("Server push unavailable, falling back", err);
  }
  if (mode !== "push" && (await tryPeriodicSync(reg))) mode = "background";
  await sendWorkerConfig(target, true, mode);
  return mode;
}

/** Keep the worker and server in step when location, preferences or units change. */
export async function updateNotificationTarget(target: NotificationTarget, mode: DeliveryMode) {
  await sendWorkerConfig(target, true, mode);
  if (mode === "push") {
    const reg = await readyRegistration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) await saveServerSubscription(sub, target);
  }
}

export async function disableNotifications(target: NotificationTarget | null) {
  if (!notificationsSupported()) return;
  const reg = await readyRegistration();
  const sub = await reg.pushManager?.getSubscription();
  if (sub) {
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  await reg.periodicSync?.unregister(PERIODIC_TAG).catch(() => {});
  if (target) await sendWorkerConfig(target, false, null);
}

/** Hand alerts to the service worker, which shows each one at most once. */
export async function deliverAlerts(items: NotifyItem[]) {
  if (!items.length || (await queryNotificationPermission()) !== "granted") return;
  await postToWorker({ type: "alerts", items });
}

export async function sendTestNotification(mode: DeliveryMode, placeName: string): Promise<string> {
  if (mode === "push") {
    const reg = await readyRegistration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      if (res.ok) return "Test sent through the push service. It should arrive in a few seconds.";
      throw new Error("The push service rejected the test. Try turning notifications off and on again.");
    }
  }
  await postToWorker({
    type: "show",
    item: {
      tag: "test",
      title: `${placeName}: test notification`,
      body: "Notifications are working.",
    },
  });
  return "Test notification shown.";
}
