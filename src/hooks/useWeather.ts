"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { fetchAirQuality, fetchForecast, searchPlaces } from "@/lib/weather/client";
import type { Forecast, Place } from "@/lib/weather/types";

const MINUTE = 60_000;
const CACHE_PREFIX = "wx:fc:";
const CACHE_LIMIT = 6;

/**
 * Last good forecast per place in localStorage, so the app paints instantly on
 * return visits and still has something to show offline.
 */
function readCached(id: string): { data: Forecast; at: number } | undefined {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + id);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function writeCached(id: string, data: Forecast, at: number) {
  try {
    localStorage.setItem(CACHE_PREFIX + id, JSON.stringify({ data, at }));
    const keys = Object.keys(localStorage)
      .filter((k) => k.startsWith(CACHE_PREFIX))
      .map((k) => ({ k, at: readCached(k.slice(CACHE_PREFIX.length))?.at ?? 0 }))
      .sort((a, b) => b.at - a.at);
    keys.slice(CACHE_LIMIT).forEach(({ k }) => localStorage.removeItem(k));
  } catch {
    /* storage full or unavailable: caching is best-effort */
  }
}

export function useForecast(place: Place | null, options: { background?: boolean } = {}) {
  const cached = place ? readCached(place.id) : undefined;
  const query = useQuery({
    queryKey: ["forecast", place?.id],
    queryFn: ({ signal }) => fetchForecast(place!.latitude, place!.longitude, { signal }),
    enabled: !!place,
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.at,
    staleTime: 10 * MINUTE,
    refetchInterval: 15 * MINUTE,
    // Keep checking in a hidden tab when the user relies on us for alerts.
    refetchIntervalInBackground: options.background ?? false,
  });

  useEffect(() => {
    if (place && query.data && query.dataUpdatedAt && query.dataUpdatedAt !== cached?.at) {
      writeCached(place.id, query.data, query.dataUpdatedAt);
    }
  }, [place, query.data, query.dataUpdatedAt, cached?.at]);

  return query;
}

export function useAirQuality(place: Place | null) {
  return useQuery({
    queryKey: ["air", place?.id],
    queryFn: ({ signal }) => fetchAirQuality(place!.latitude, place!.longitude, { signal }),
    enabled: !!place,
    staleTime: 30 * MINUTE,
    retry: 1,
  });
}

export function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export function usePlaceSearch(query: string) {
  const q = useDebounced(query.trim(), 250);
  return useQuery({
    queryKey: ["places", q.toLowerCase()],
    queryFn: ({ signal }) => searchPlaces(q, signal),
    enabled: q.length >= 2,
    staleTime: 24 * 60 * MINUTE,
    placeholderData: keepPreviousData,
  });
}

/** Re-renders every `intervalMs` so relative times ("3 min ago") stay fresh. */
export function useNow(intervalMs = MINUTE): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}
