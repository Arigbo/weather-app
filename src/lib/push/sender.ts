import * as webpush from "web-push";
import {
  dailySummary,
  evaluateAlerts,
  filterByPrefs,
  isSummaryDue,
} from "../alerts";
import { localNowIso } from "../time";
import { fetchForecast, placeKey } from "../weather/client";
import type { Forecast } from "../weather/types";
import type { PushRecord, PushStore } from "./store";

export interface PushPayload {
  title: string;
  body: string;
  /** Notifications with the same tag replace each other instead of stacking. */
  tag: string;
  url?: string;
  severity?: "info" | "warning" | "severe";
}

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export function getVapidConfig(): VapidConfig | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return {
    publicKey,
    privateKey,
    subject: process.env.VAPID_SUBJECT || "mailto:notifications@example.com",
  };
}

let configured = false;
function ensureConfigured(): VapidConfig {
  const cfg = getVapidConfig();
  if (!cfg) throw new Error("VAPID keys are not configured");
  if (!configured) {
    webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
    configured = true;
  }
  return cfg;
}

export type SendResult = "ok" | "gone" | "error";

export type Transport = (record: PushRecord, payload: PushPayload) => Promise<SendResult>;

export const webPushTransport: Transport = async (record, payload) => {
  ensureConfigured();
  try {
    await webpush.sendNotification(record.subscription, JSON.stringify(payload), {
      TTL: 60 * 60 * 3,
      urgency: payload.severity === "severe" ? "high" : "normal",
      topic: payload.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined,
    });
    return "ok";
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    // 404/410: the browser unsubscribed or the subscription expired.
    if (status === 404 || status === 410) return "gone";
    console.error("[push] send failed", status, (err as Error).message);
    return "error";
  }
};

const SENT_TTL_MS = 48 * 60 * 60 * 1000;
/** Cap per run so a stormy day doesn't produce a burst of notifications. */
const MAX_PER_RUN = 3;

export interface SweepResult {
  subscriptions: number;
  locations: number;
  sent: number;
  removed: number;
  errors: number;
}

export function pendingPayloads(record: PushRecord, forecast: Forecast, nowIso?: string): PushPayload[] {
  const now = nowIso ?? localNowIso(forecast.utc_offset_seconds);
  const { prefs, units, place } = record;
  const payloads: PushPayload[] = [];

  const alerts = filterByPrefs(
    evaluateAlerts(forecast, { units, rainThreshold: prefs.rainThreshold, nowIso: now }),
    prefs,
  ).filter((a) => !record.sent[a.id]);
  for (const a of alerts) {
    payloads.push({
      title: `${place.name}: ${a.title}`,
      body: a.body,
      tag: a.id,
      severity: a.severity,
      url: "/",
    });
  }

  if (prefs.dailySummary && isSummaryDue(now, prefs.summaryHour)) {
    const summary = dailySummary(forecast, units, now);
    if (summary && !record.sent[summary.id]) {
      payloads.push({
        title: `${place.name} · ${summary.title}`,
        body: summary.body,
        tag: summary.id,
        severity: "info",
        url: "/",
      });
    }
  }
  return payloads.slice(0, MAX_PER_RUN);
}

/**
 * One pass over every subscription: fetch each distinct location's forecast
 * once, work out what's new for each subscriber, deliver, and record it.
 */
export async function runAlertSweep(
  store: PushStore,
  options: {
    transport?: Transport;
    getForecast?: (lat: number, lon: number) => Promise<Forecast>;
    now?: number;
  } = {},
): Promise<SweepResult> {
  const transport = options.transport ?? webPushTransport;
  const getForecast =
    options.getForecast ?? ((lat, lon) => fetchForecast(lat, lon, { cache: "no-store" }));
  const now = options.now ?? Date.now();
  const records = await store.all();
  const result: SweepResult = {
    subscriptions: records.length,
    locations: 0,
    sent: 0,
    removed: 0,
    errors: 0,
  };

  const byLocation = new Map<string, PushRecord[]>();
  for (const r of records) {
    if (!r.prefs.enabled) continue;
    const key = placeKey(r.place.latitude, r.place.longitude);
    byLocation.set(key, [...(byLocation.get(key) ?? []), r]);
  }
  result.locations = byLocation.size;

  for (const group of byLocation.values()) {
    let forecast: Forecast;
    try {
      forecast = await getForecast(group[0].place.latitude, group[0].place.longitude);
    } catch (err) {
      console.error("[push] forecast failed", (err as Error).message);
      result.errors += group.length;
      continue;
    }
    const nowIso = localNowIso(forecast.utc_offset_seconds, now);

    for (const record of group) {
      let gone = false;
      let changed = false;
      for (const payload of pendingPayloads(record, forecast, nowIso)) {
        const outcome = await transport(record, payload);
        if (outcome === "gone") {
          gone = true;
          break;
        }
        if (outcome === "ok") {
          record.sent[payload.tag] = now;
          result.sent++;
          changed = true;
        } else {
          result.errors++;
        }
      }
      if (gone) {
        await store.remove(record.id);
        result.removed++;
        continue;
      }
      for (const [id, at] of Object.entries(record.sent)) {
        if (now - at > SENT_TTL_MS) {
          delete record.sent[id];
          changed = true;
        }
      }
      if (changed) {
        record.updatedAt = now;
        await store.put(record);
      }
    }
  }
  return result;
}
