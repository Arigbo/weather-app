import { NextResponse } from "next/server";
import { getVapidConfig } from "@/lib/push/sender";
import { getStore, subscriptionId, type PushRecord } from "@/lib/push/store";
import { parseSubscribeBody, parseSubscription, ValidationError } from "@/lib/push/validate";

export const dynamic = "force-dynamic";

function unavailable() {
  return NextResponse.json({ error: "Push notifications are not configured" }, { status: 503 });
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("Invalid JSON body");
  }
}

/** Create or update a subscription (location, preferences and units). */
export async function POST(req: Request) {
  const store = getVapidConfig() ? getStore() : null;
  if (!store) return unavailable();
  try {
    const body = parseSubscribeBody(await readJson(req));
    const id = subscriptionId(body.subscription.endpoint);
    const existing = await store.get(id);
    const now = Date.now();
    const samePlace =
      existing &&
      existing.place.latitude === body.place.latitude &&
      existing.place.longitude === body.place.longitude;
    const record: PushRecord = {
      id,
      ...body,
      // Keep delivery history for the same place so updates don't re-send.
      sent: samePlace ? existing.sent : {},
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    await store.put(record);
    return NextResponse.json({ id });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[push] subscribe failed", err);
    return NextResponse.json({ error: "Could not save subscription" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const store = getVapidConfig() ? getStore() : null;
  if (!store) return unavailable();
  try {
    const body = (await readJson(req)) as { subscription?: unknown };
    const sub = parseSubscription(body.subscription);
    await store.remove(subscriptionId(sub.endpoint));
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    console.error("[push] unsubscribe failed", err);
    return NextResponse.json({ error: "Could not remove subscription" }, { status: 500 });
  }
}
