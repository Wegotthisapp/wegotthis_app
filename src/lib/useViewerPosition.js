// Where the person looking at the app is, so we can say how far a task is.
//
// The position is asked for once per app session and shared by every page.
// If the person says no (or the device can't tell), position stays null and
// pages fall back to showing the task's area name instead of a distance.

import { useEffect, useState } from "react";
import { Geolocation } from "@capacitor/geolocation";
import { distanceKm } from "./matching";

let cached; // [lat, lng] | null once known
let pending;

function requestPosition() {
  if (cached !== undefined) return Promise.resolve(cached);
  if (!pending) {
    pending = Geolocation.getCurrentPosition({ timeout: 10000, maximumAge: 300000 })
      .then((pos) => [pos.coords.latitude, pos.coords.longitude])
      .catch(() => null)
      .then((p) => {
        cached = p;
        return p;
      });
  }
  return pending;
}

export function useViewerPosition() {
  const [position, setPosition] = useState(cached ?? null);
  const [ready, setReady] = useState(cached !== undefined);

  useEffect(() => {
    let alive = true;
    requestPosition().then((p) => {
      if (!alive) return;
      setPosition(p);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  return { position, ready };
}

// Distance in km from the viewer to a task, or null if either is unknown.
export function taskDistanceKm(task, position) {
  if (!position || task?.location_lat == null || task?.location_lng == null) return null;
  return distanceKm(position[0], position[1], Number(task.location_lat), Number(task.location_lng));
}

export function formatAway(km) {
  if (km == null) return null;
  if (km < 1) return "under 1 km away";
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
}
