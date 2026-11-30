import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getVapidConfig, runAlertSweep } from "@/lib/push/sender";
import { getStore } from "@/lib/push/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const header = req.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Hourly sweep: evaluate every subscriber's forecast and push anything new.
 * Call it from any scheduler with `Authorization: Bearer $CRON_SECRET`
 * (Vercel Cron sends this header automatically; see README for GitHub Actions).
 */
export async function GET(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const store = getVapidConfig() ? getStore() : null;
  if (!store) {
    return NextResponse.json({ error: "Push notifications are not configured" }, { status: 503 });
  }
  const started = Date.now();
  const result = await runAlertSweep(store);
  return NextResponse.json({ ...result, ms: Date.now() - started });
}
