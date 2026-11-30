/**
 * Weather service worker.
 *
 *  - push:            server-sent alerts (Web Push, works with the app closed)
 *  - periodicsync:    hourly background checks for installed apps (Chromium)
 *  - message:'alerts' foreground checks posted by the page while it is hidden
 *  - fetch:           offline app shell (network-first pages, cache-first static assets)
 *
 * Every notification path goes through `notifyOnce`, which dedups by alert id
 * so the same event is never announced twice, whichever path saw it first.
 */

const SHELL_CACHE = "wx-shell-v1";
const STATE_CACHE = "wx-state";
const DEV = new URL(self.location.href).searchParams.has("dev");
const SEEN_TTL_MS = 48 * 60 * 60 * 1000;
const ICON = "/icons/icon-192.png";
const BADGE = "/icons/badge-96.png";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith("wx-shell-") && k !== SHELL_CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

// ---------- small persisted state (Cache Storage is available in SW) ----------

async function readState(key) {
  const cache = await caches.open(STATE_CACHE);
  const res = await cache.match(`/__wx-state/${key}`);
  return res ? res.json() : null;
}

async function writeState(key, value) {
  const cache = await caches.open(STATE_CACHE);
  await cache.put(
    `/__wx-state/${key}`,
    new Response(JSON.stringify(value), { headers: { "content-type": "application/json" } }),
  );
}

// ---------- notifications ----------

let seenLock = Promise.resolve();

/** items: [{ tag, title, body, severity, url }] */
function notifyOnce(items) {
  const run = async () => {
    const now = Date.now();
    const seen = (await readState("seen")) || {};
    for (const [tag, at] of Object.entries(seen)) if (now - at > SEEN_TTL_MS) delete seen[tag];
    let shown = 0;
    for (const item of items) {
      if (!item || !item.tag || seen[item.tag] || shown >= 3) continue;
      await show(item);
      seen[item.tag] = now;
      shown++;
    }
    await writeState("seen", seen);
  };
  // Serialise so concurrent push + sync events can't both miss each other's writes.
  seenLock = seenLock.then(run, run);
  return seenLock;
}

function show(item) {
  const severe = item.severity === "severe";
  return self.registration.showNotification(item.title, {
    body: item.body,
    tag: item.tag,
    icon: ICON,
    badge: BADGE,
    renotify: severe,
    requireInteraction: severe,
    data: { url: item.url || "/" },
  });
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Weather update", body: event.data ? event.data.text() : "" };
  }
  const item = {
    tag: payload.tag || `push-${Date.now()}`,
    title: payload.title || "Weather update",
    body: payload.body || "",
    severity: payload.severity,
    url: payload.url,
  };
  // A push must always show something (browsers penalise silent pushes), so
  // the test notification and repeats bypass dedup and simply replace by tag.
  event.waitUntil(
    (async () => {
      const seen = (await readState("seen")) || {};
      if (item.tag !== "test" && !seen[item.tag]) return notifyOnce([item]);
      return show(item);
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "config") {
    event.waitUntil(writeState("config", msg.config));
  } else if (msg.type === "alerts" && Array.isArray(msg.items)) {
    event.waitUntil(notifyOnce(msg.items));
  } else if (msg.type === "show" && msg.item) {
    event.waitUntil(show(msg.item));
  }
});

async function backgroundCheck() {
  const cfg = await readState("config");
  // In push mode the server is responsible; avoid double work.
  if (!cfg || !cfg.enabled || cfg.mode === "push") return;
  const res = await fetch("/api/alerts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      latitude: cfg.latitude,
      longitude: cfg.longitude,
      prefs: cfg.prefs,
      units: cfg.units,
    }),
  });
  if (!res.ok) return;
  const { alerts = [], summary } = await res.json();
  const items = alerts.map((a) => ({
    tag: a.id,
    title: `${cfg.placeName}: ${a.title}`,
    body: a.body,
    severity: a.severity,
  }));
  if (summary) items.push({ tag: summary.id, title: `${cfg.placeName} · ${summary.title}`, body: summary.body });
  await notifyOnce(items);
}

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "weather-alerts") event.waitUntil(backgroundCheck().catch(() => {}));
});

// ---------- offline shell ----------

self.addEventListener("fetch", (event) => {
  if (DEV) return;
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(request);
          const cache = await caches.open(SHELL_CACHE);
          cache.put("/", res.clone());
          return res;
        } catch {
          return (await caches.match("/")) || Response.error();
        }
      })(),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        const res = await fetch(request);
        if (res.ok) (await caches.open(SHELL_CACHE)).put(request, res.clone());
        return res;
      })(),
    );
  }
});
