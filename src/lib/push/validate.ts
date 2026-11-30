import { sanitizePrefs, type AlertPrefs } from "../alerts";
import type { UnitSystem } from "../units";
import type { StoredSubscription } from "./store";

/**
 * The server POSTs to whatever endpoint a browser hands us, so only accept
 * the real browser push services. Anything else would let a caller make this
 * server send requests to arbitrary hosts (SSRF).
 */
const PUSH_HOST_SUFFIXES = [
  ".googleapis.com", // Chrome, Edge (FCM)
  ".push.services.mozilla.com", // Firefox
  ".push.apple.com", // Safari / iOS
  ".notify.windows.com", // Legacy Edge / Windows
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.port) return false;
  const host = url.hostname.toLowerCase();
  return PUSH_HOST_SUFFIXES.some((s) => host.endsWith(s) || host === s.slice(1));
}

export interface SubscribeBody {
  subscription: StoredSubscription;
  place: { name: string; latitude: number; longitude: number };
  prefs: AlertPrefs;
  units: UnitSystem;
}

export class ValidationError extends Error {}

const isStr = (v: unknown, max = 2048): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= max;

export function parseCoords(lat: unknown, lon: unknown): { latitude: number; longitude: number } {
  if (
    typeof lat !== "number" ||
    typeof lon !== "number" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    throw new ValidationError("Invalid coordinates");
  }
  return { latitude: lat, longitude: lon };
}

export function parseUnits(u: unknown): UnitSystem {
  return u === "imperial" ? "imperial" : "metric";
}

export function parseSubscription(input: unknown): StoredSubscription {
  const s = input as Partial<StoredSubscription> | null;
  if (!s || !isStr(s.endpoint) || !s.keys || !isStr(s.keys.p256dh, 256) || !isStr(s.keys.auth, 256)) {
    throw new ValidationError("Invalid push subscription");
  }
  if (!isAllowedPushEndpoint(s.endpoint)) {
    throw new ValidationError("Unsupported push service");
  }
  return {
    endpoint: s.endpoint,
    expirationTime: typeof s.expirationTime === "number" ? s.expirationTime : null,
    keys: { p256dh: s.keys.p256dh, auth: s.keys.auth },
  };
}

export function parseSubscribeBody(input: unknown): SubscribeBody {
  const b = (input ?? {}) as Record<string, unknown>;
  const place = (b.place ?? {}) as Record<string, unknown>;
  const coords = parseCoords(place.latitude, place.longitude);
  return {
    subscription: parseSubscription(b.subscription),
    place: {
      name: isStr(place.name, 120) ? place.name : "Your location",
      ...coords,
    },
    prefs: sanitizePrefs(b.prefs),
    units: parseUnits(b.units),
  };
}
