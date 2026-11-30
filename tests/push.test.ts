import { describe, expect, it, vi } from "vitest";
import { DEFAULT_ALERT_PREFS } from "@/lib/alerts";
import { pendingPayloads, runAlertSweep, type PushPayload, type Transport } from "@/lib/push/sender";
import { createMemoryStore, subscriptionId, type PushRecord } from "@/lib/push/store";
import { isAllowedPushEndpoint, parseSubscribeBody, ValidationError } from "@/lib/push/validate";
import { makeForecast } from "./fixtures";

// Placeholder subscription keys: validation only checks shape, and delivery is faked.
const keys = { p256dh: "test-p256dh-public-key", auth: "test-auth" };

function record(over: Partial<PushRecord> = {}): PushRecord {
  const endpoint = over.subscription?.endpoint ?? `https://fcm.googleapis.com/fcm/send/${Math.random()}`;
  return {
    id: subscriptionId(endpoint),
    subscription: { endpoint, keys },
    place: { name: "Lagos", latitude: 6.45, longitude: 3.39 },
    prefs: { ...DEFAULT_ALERT_PREFS, enabled: true },
    units: "metric",
    sent: {},
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

// 10:20 local in Lagos (UTC+1) on the fixture's first day.
const NOW = Date.UTC(2026, 10, 30, 9, 20);

describe("push endpoint validation", () => {
  it("accepts real browser push services only", () => {
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(isAllowedPushEndpoint("https://web.push.apple.com/QGx")).toBe(true);
    expect(isAllowedPushEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(isAllowedPushEndpoint("https://169.254.169.254/latest")).toBe(false);
    expect(isAllowedPushEndpoint("https://evil.com/fcm.googleapis.com")).toBe(false);
    expect(isAllowedPushEndpoint("https://googleapis.com.evil.com/")).toBe(false);
    expect(isAllowedPushEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
  });

  it("validates subscribe bodies", () => {
    const body = parseSubscribeBody({
      subscription: { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys },
      place: { name: "Lagos", latitude: 6.45, longitude: 3.39 },
      prefs: { rainThreshold: 70 },
      units: "imperial",
    });
    expect(body.prefs.rainThreshold).toBe(70);
    expect(body.units).toBe("imperial");
    expect(() =>
      parseSubscribeBody({
        subscription: { endpoint: "https://fcm.googleapis.com/x", keys },
        place: { latitude: 200, longitude: 0 },
      }),
    ).toThrow(ValidationError);
    expect(() => parseSubscribeBody({ subscription: { endpoint: "https://fcm.googleapis.com/x" }, place: { latitude: 0, longitude: 0 } })).toThrow(
      "Invalid push subscription",
    );
  });
});

describe("pendingPayloads", () => {
  it("prefixes the place and skips alerts already sent", () => {
    const { forecast } = makeForecast().hour("2026-11-30T13:00", { precipitation_probability: 85 });
    const r = record();
    const [p] = pendingPayloads(r, forecast, "2026-11-30T10:20");
    expect(p).toMatchObject({ title: "Lagos: Rain likely around 1 PM", tag: "rain:2026-11-30:afternoon" });
    r.sent[p.tag] = 1;
    expect(pendingPayloads(r, forecast, "2026-11-30T10:20")).toEqual([]);
  });

  it("adds the daily summary in its window when enabled", () => {
    const { forecast } = makeForecast();
    const r = record({ prefs: { ...DEFAULT_ALERT_PREFS, enabled: true, dailySummary: true, summaryHour: 10 } });
    expect(pendingPayloads(r, forecast, "2026-11-30T10:20").map((p) => p.tag)).toEqual(["summary:2026-11-30"]);
    expect(pendingPayloads(r, forecast, "2026-11-30T14:20")).toEqual([]);
  });
});

describe("runAlertSweep", () => {
  it("fetches each location once, delivers new alerts once, and removes dead subscriptions", async () => {
    const store = createMemoryStore();
    const a = record();
    const b = record();
    const gone = record({ place: { name: "Oslo", latitude: 59.91, longitude: 10.75 } });
    const disabled = record({ prefs: { ...DEFAULT_ALERT_PREFS, enabled: false } });
    for (const r of [a, b, gone, disabled]) await store.put(r);

    const { forecast } = makeForecast().hour("2026-11-30T12:00", { precipitation_probability: 90 });
    const getForecast = vi.fn(async () => structuredClone(forecast));
    const delivered: [string, PushPayload][] = [];
    const transport: Transport = async (r, p) => {
      if (r.id === gone.id) return "gone";
      delivered.push([r.id, p]);
      return "ok";
    };

    const first = await runAlertSweep(store, { transport, getForecast, now: NOW });
    expect(first).toEqual({ subscriptions: 4, locations: 2, sent: 2, removed: 1, errors: 0 });
    expect(getForecast).toHaveBeenCalledTimes(2);
    expect(delivered.map(([id]) => id).sort()).toEqual([a.id, b.id].sort());
    expect(await store.get(gone.id)).toBeNull();
    expect((await store.get(a.id))!.sent["rain:2026-11-30:afternoon"]).toBe(NOW);

    const second = await runAlertSweep(store, { transport, getForecast, now: NOW + 3600_000 });
    expect(second.sent).toBe(0);
  });

  it("counts transport errors without recording the alert as sent", async () => {
    const store = createMemoryStore();
    const r = record();
    await store.put(r);
    const { forecast } = makeForecast().hour("2026-11-30T12:00", { precipitation_probability: 90 });
    const result = await runAlertSweep(store, {
      transport: async () => "error",
      getForecast: async () => forecast,
      now: NOW,
    });
    expect(result.errors).toBe(1);
    expect((await store.get(r.id))!.sent).toEqual({});
  });

  it("prunes delivery history older than 48 hours", async () => {
    const store = createMemoryStore();
    const r = record({ sent: { "rain:old": NOW - 49 * 3600_000, "rain:recent": NOW - 3600_000 } });
    await store.put(r);
    await runAlertSweep(store, {
      transport: async () => "ok",
      getForecast: async () => makeForecast().forecast,
      now: NOW,
    });
    expect(Object.keys((await store.get(r.id))!.sent)).toEqual(["rain:recent"]);
  });
});
