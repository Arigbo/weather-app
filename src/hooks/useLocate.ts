"use client";
import { useSetAtom } from "jotai";
import { useCallback, useState } from "react";
import { reverseGeocode } from "@/lib/weather/client";
import type { Place } from "@/lib/weather/types";
import { pushToastAtom, selectPlaceAtom } from "@/state/atoms";

function positionError(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return "Location access is off. Allow it in your browser settings, or search for a city.";
    case err.POSITION_UNAVAILABLE:
      return "Your location isn't available right now. Try searching for a city.";
    case err.TIMEOUT:
      return "Finding your location took too long. Please try again.";
    default:
      return "Couldn't get your location.";
  }
}

export function getPosition(options?: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("This browser can't share your location. Search for a city instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, (err) => reject(new Error(positionError(err))), {
      enableHighAccuracy: false,
      timeout: 10_000,
      maximumAge: 10 * 60_000,
      ...options,
    });
  });
}

export async function locatePlace(): Promise<Place> {
  const pos = await getPosition();
  return reverseGeocode(pos.coords.latitude, pos.coords.longitude);
}

/** True when the browser will hand over location without prompting. */
export async function geolocationGranted(): Promise<boolean> {
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" });
    return status?.state === "granted";
  } catch {
    return false;
  }
}

export function useLocate() {
  const [locating, setLocating] = useState(false);
  const selectPlace = useSetAtom(selectPlaceAtom);
  const toast = useSetAtom(pushToastAtom);

  const locate = useCallback(async () => {
    setLocating(true);
    try {
      const place = await locatePlace();
      selectPlace(place);
      return place;
    } catch (err) {
      toast({ message: (err as Error).message, tone: "error" });
      return null;
    } finally {
      setLocating(false);
    }
  }, [selectPlace, toast]);

  return { locate, locating };
}
