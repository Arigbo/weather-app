import { NextResponse } from "next/server";
import { getVapidConfig, webPushTransport } from "@/lib/push/sender";
import { getStore, subscriptionId } from "@/lib/push/store";
import { parseSubscription, ValidationError } from "@/lib/push/validate";

export const dynamic = "force-dynamic";

/**
 * Sends a test notification through the real push service to a subscription
 * that is already registered — proves the whole server → browser path works.
 */
export async function POST(req: Request) {
  const store = getVapidConfig() ? getStore() : null;
  if (!store) {
    return NextResponse.json({ error: "Push notifications are not configured" }, { status: 503 });
  }
  try {
    const body = (await req.json()) as { subscription?: unknown };
    const sub = parseSubscription(body.subscription);
    const record = await store.get(subscriptionId(sub.endpoint));
    if (!record) return NextResponse.json({ error: "Subscription not found" }, { status: 404 });

    const outcome = await webPushTransport(record, {
      title: `${record.place.name}: test notification`,
      body: "Push notifications are working. You'll hear from us when the weather turns.",
      tag: "test",
      url: "/",
    });
    if (outcome === "gone") await store.remove(record.id);
    return NextResponse.json({ ok: outcome === "ok", outcome }, { status: outcome === "ok" ? 200 : 502 });
  } catch (err) {
    if (err instanceof ValidationError || err instanceof SyntaxError) {
      return NextResponse.json({ error: (err as Error).message }, { status: 400 });
    }
    console.error("[push] test failed", err);
    return NextResponse.json({ error: "Could not send test notification" }, { status: 500 });
  }
}
