"use client";
import dynamic from "next/dynamic";
import { ForecastSkeleton } from "@/components/States";

/**
 * The app reads saved places and settings from localStorage on first render,
 * so it renders client-only; the server sends a skeleton that matches the
 * layout to keep first paint stable.
 */
const WeatherApp = dynamic(() => import("@/components/WeatherApp"), {
  ssr: false,
  loading: () => (
    <div className="min-h-dvh">
      <div className="sky" aria-hidden />
      <div className="h-[4.5rem]" />
      <main className="mx-auto max-w-6xl px-4">
        <ForecastSkeleton />
      </main>
    </div>
  ),
});

export default function Page() {
  return <WeatherApp />;
}
