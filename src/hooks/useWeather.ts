"use client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { fetchAirQuality, fetchForecast, searchPlaces } from "@/lib/weather/client";
import type { Forecast, Place } from "@/lib/weather/types";

const MINUTE = 60_000;
const CACHE_PREFIX = "wx:fc:";
const CACHE_INDEX = "wx:fc-index";
const CACHE_LIMIT = 6;

/**
 * Last good forecast per place in localStorage, so the app paints instantly on
 * return visits and still has something to show offline. A small index
 * (id → saved-at) keeps eviction cheap without re-parsing every entry.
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
    const index = JSON.parse(localStorage.getItem(CACHE_INDEX) ?? "{}") as Record<string, number>;
    index[id] = at;
    const evicted = Object.entries(index)
      .sort((a, b) => b[1] - a[1])
      .slice(CACHE_LIMIT)
      .map(([key]) => key);
    for (const key of evicted) {
      localStorage.removeItem(CACHE_PREFIX + key);
      delete index[key];
    }
    localStorage.setItem(CACHE_PREFIX + id, JSON.stringify({ data, at }));
    localStorage.setItem(CACHE_INDEX, JSON.stringify(index));
  } catch {
    /* storage full or unavailable: caching is best-effort */
  }
}

export function useForecast(place: Place | null, options: { background?: boolean } = {}) {
  const placeId = place?.id;
  // Read once per place, not on every render (entries are ~30 KB of JSON).
  const cached = useMemo(() => (placeId ? readCached(placeId) : undefined), [placeId]);
  const query = useQuery({
    queryKey: ["forecast", placeId],
    queryFn: ({ signal }) => fetchForecast(place!.latitude, place!.longitude, { signal }),
    enabled: !!place,
    initialData: cached?.data,
    initialDataUpdatedAt: cached?.at,
    staleTime: 10 * MINUTE,
    refetchInterval: 15 * MINUTE,
    // Keep checking in a hidden tab when the user relies on us for alerts.
    refetchIntervalInBackground: options.background ?? false,
  });

  const lastWritten = useRef(cached?.at);
  useEffect(() => {
    if (placeId && query.data && query.dataUpdatedAt && query.dataUpdatedAt !== lastWritten.current) {
      lastWritten.current = query.dataUpdatedAt;
      writeCached(placeId, query.data, query.dataUpdatedAt);
    }
  }, [placeId, query.data, query.dataUpdatedAt]);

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
