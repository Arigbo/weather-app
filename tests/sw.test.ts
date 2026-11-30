import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Runs public/sw.js in a sandbox with fake `self`, `caches` and `clients`, so
 * the notification logic is tested without a browser.
 */
const source = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

type Listener = (event: Record<string, unknown>) => void;

function loadWorker(fetchImpl: typeof fetch = vi.fn()) {
  const listeners: Record<string, Listener> = {};
  const store = new Map<string, Map<string, string>>();
  const caches = {
    async open(name: string) {
      if (!store.has(name)) store.set(name, new Map());
      const c = store.get(name)!;
      return {
        async match(key: string) {
          return c.has(key) ? new Response(c.get(key)) : undefined;
        },
        async put(key: string, res: Response) {
          c.set(typeof key === "string" ? key : String(key), await res.text());
        },
      };
    },
    async keys() {
      return [...store.keys()];
    },
    async delete(name: string) {
      return store.delete(name);
    },
    async match() {
      return undefined;
    },
  };
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const windowClient = { url: "https://app.test/", focus: vi.fn() };
  const self = {
    location: { href: "https://app.test/sw.js", origin: "https://app.test" },
    registration: {
      showNotification: vi.fn(async (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options });
      }),
    },
    clients: {
      claim: vi.fn(),
      matchAll: vi.fn(async () => [] as unknown[]),
      openWindow: vi.fn(),
    },
    skipWaiting: vi.fn(),
    addEventListener: (type: string, fn: Listener) => {
      listeners[type] = fn;
    },
  };
  runInNewContext(source, { self, caches, fetch: fetchImpl, Response, URL, console, Date, JSON, Object, Promise });

  async function dispatch(type: string, extra: Record<string, unknown>) {
    const pending: Promise<unknown>[] = [];
    listeners[type]({ ...extra, waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
  }
  return { self, shown, dispatch, windowClient };
}

const items = [
  { tag: "rain:2026-11-30:afternoon", title: "Lagos: Rain likely around 2 PM", body: "80% chance" },
  { tag: "uv:2026-11-30", title: "Lagos: Very high UV", body: "Wear sunscreen" },
];

describe("service worker", () => {
  let sw: ReturnType<typeof loadWorker>;
  beforeEach(() => {
    sw = loadWorker();
  });

  it("shows alerts from the page once each", async () => {
    await sw.dispatch("message", { data: { type: "alerts", items } });
    expect(sw.shown.map((s) => s.options.tag)).toEqual(items.map((i) => i.tag));
    await sw.dispatch("message", { data: { type: "alerts", items } });
    expect(sw.shown).toHaveLength(2);
  });

  it("caps a burst at three notifications", async () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ tag: `t${i}`, title: `T${i}`, body: "" }));
    await sw.dispatch("message", { data: { type: "alerts", items: many } });
    expect(sw.shown).toHaveLength(3);
  });

  it("shows pushed payloads and makes severe ones sticky", async () => {
    const payload = { title: "Lagos: Thunderstorm around 3 PM", body: "Stay indoors", tag: "severe:x", severity: "severe" };
    await sw.dispatch("push", { data: { json: () => payload, text: () => JSON.stringify(payload) } });
    expect(sw.shown[0]).toMatchObject({
      title: payload.title,
      options: { tag: "severe:x", requireInteraction: true, renotify: true, icon: "/icons/icon-192.png" },
    });
  });

  it("replaces, rather than stacks, a pushed alert the page already announced", async () => {
    await sw.dispatch("message", { data: { type: "alerts", items: [items[0]] } });
    const payload = { title: "again", body: "", tag: items[0].tag };
    await sw.dispatch("push", { data: { json: () => payload, text: () => "" } });
    // Browsers require every push to show something; same tag + no renotify = silent replace.
    expect(sw.shown.map((s) => s.options.tag)).toEqual([items[0].tag, items[0].tag]);
    expect(sw.shown[1].options.renotify).toBe(false);
  });

  it("survives a non-JSON push", async () => {
    await sw.dispatch("push", { data: { json: () => { throw new Error("bad"); }, text: () => "hello" } });
    expect(sw.shown[0]).toMatchObject({ title: "Weather update", options: { body: "hello" } });
  });

  it("focuses an open window on click, or opens one", async () => {
    const close = vi.fn();
    sw.self.clients.matchAll.mockResolvedValueOnce([sw.windowClient]);
    await sw.dispatch("notificationclick", { notification: { close, data: { url: "/" } } });
    expect(close).toHaveBeenCalled();
    expect(sw.windowClient.focus).toHaveBeenCalled();

    await sw.dispatch("notificationclick", { notification: { close, data: {} } });
    expect(sw.self.clients.openWindow).toHaveBeenCalledWith("https://app.test/");
  });

  it("runs background checks against /api/alerts using the saved config", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        alerts: [{ id: "wind:x", title: "Strong wind gusts", body: "Secure objects", severity: "warning" }],
        summary: { id: "summary:x", title: "Today: Sunny", body: "Nice" },
      }),
    );
    sw = loadWorker(fetchMock as unknown as typeof fetch);
    const config = { enabled: true, mode: "background", latitude: 1, longitude: 2, placeName: "Lagos", prefs: {}, units: "metric" };
    await sw.dispatch("message", { data: { type: "config", config } });
    await sw.dispatch("periodicsync", { tag: "weather-alerts" });
    expect(fetchMock).toHaveBeenCalledWith("/api/alerts", expect.objectContaining({ method: "POST" }));
    expect(sw.shown.map((s) => s.title)).toEqual(["Lagos: Strong wind gusts", "Lagos · Today: Sunny"]);
  });

  it("skips background checks when push is handling delivery or alerts are off", async () => {
    const fetchMock = vi.fn();
    sw = loadWorker(fetchMock as unknown as typeof fetch);
    await sw.dispatch("message", { data: { type: "config", config: { enabled: true, mode: "push" } } });
    await sw.dispatch("periodicsync", { tag: "weather-alerts" });
    await sw.dispatch("message", { data: { type: "config", config: { enabled: false, mode: null } } });
    await sw.dispatch("periodicsync", { tag: "weather-alerts" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
