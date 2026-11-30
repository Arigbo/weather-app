import { NextResponse } from "next/server";
import { getVapidConfig } from "@/lib/push/sender";
import { getStore } from "@/lib/push/store";

export const dynamic = "force-dynamic";

/** Tells the client whether server push is available and how to subscribe. */
export function GET() {
  const vapid = getVapidConfig();
  const store = vapid ? getStore() : null;
  return NextResponse.json({
    enabled: Boolean(vapid && store),
    publicKey: vapid && store ? vapid.publicKey : null,
  });
}
