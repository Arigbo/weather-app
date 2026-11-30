import { createHash } from "node:crypto";
import type { AlertPrefs } from "../alerts";
import type { UnitSystem } from "../units";

export interface StoredSubscription {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
}

export interface PushRecord {
  id: string;
  subscription: StoredSubscription;
  place: { name: string; latitude: number; longitude: number };
  prefs: AlertPrefs;
  units: UnitSystem;
  /** Alert id → epoch ms it was delivered. Pruned after 48 h. */
  sent: Record<string, number>;
  createdAt: number;
  updatedAt: number;
}

export interface PushStore {
  readonly kind: "redis" | "memory";
  get(id: string): Promise<PushRecord | null>;
  put(record: PushRecord): Promise<void>;
  remove(id: string): Promise<void>;
  all(): Promise<PushRecord[]>;
}

const HASH_KEY = "weather:push:subscriptions";

export function subscriptionId(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("base64url").slice(0, 24);
}

/**
 * Upstash Redis / Vercel KV over their REST API. Plain `fetch`, no SDK:
 * the protocol is one JSON array per command.
 */
class RedisRestStore implements PushStore {
  readonly kind = "redis" as const;
  constructor(
    private url: string,
    private token: string,
  ) {}

  private async cmd<T>(...args: (string | number)[]): Promise<T> {
    const res = await fetch(this.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    const data = (await res.json()) as { result?: T; error?: string };
    if (!res.ok || data.error) throw new Error(`Redis ${args[0]} failed: ${data.error ?? res.status}`);
    return data.result as T;
  }

  async get(id: string) {
    const raw = await this.cmd<string | null>("HGET", HASH_KEY, id);
    return raw ? (JSON.parse(raw) as PushRecord) : null;
  }
  async put(record: PushRecord) {
    await this.cmd("HSET", HASH_KEY, record.id, JSON.stringify(record));
  }
  async remove(id: string) {
    await this.cmd("HDEL", HASH_KEY, id);
  }
  async all() {
    const flat = await this.cmd<string[]>("HGETALL", HASH_KEY);
    const out: PushRecord[] = [];
    for (let i = 1; i < flat.length; i += 2) {
      try {
        out.push(JSON.parse(flat[i]) as PushRecord);
      } catch {
        /* skip corrupt entry */
      }
    }
    return out;
  }
}

/** Process-local; fine for `next dev`, lost on every serverless cold start. */
class MemoryStore implements PushStore {
  readonly kind = "memory" as const;
  private map = new Map<string, PushRecord>();
  async get(id: string) {
    return this.map.get(id) ?? null;
  }
  async put(record: PushRecord) {
    this.map.set(record.id, structuredClone(record));
  }
  async remove(id: string) {
    this.map.delete(id);
  }
  async all() {
    return [...this.map.values()].map((r) => structuredClone(r));
  }
}

const g = globalThis as unknown as { __weatherPushStore?: PushStore };

export function getStore(): PushStore | null {
  if (g.__weatherPushStore) return g.__weatherPushStore;
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (url && token) {
    g.__weatherPushStore = new RedisRestStore(url, token);
  } else if (process.env.NODE_ENV !== "production" || process.env.PUSH_ALLOW_MEMORY_STORE === "1") {
    g.__weatherPushStore = new MemoryStore();
  } else {
    return null;
  }
  return g.__weatherPushStore;
}

/** Test hook. */
export function setStoreForTesting(store: PushStore | undefined) {
  g.__weatherPushStore = store;
}

export function createMemoryStore(): PushStore {
  return new MemoryStore();
}
