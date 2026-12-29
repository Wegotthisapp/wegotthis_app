// Location privacy helpers.
//
// Task locations are public, so we never store an exact point. Coordinates
// are rounded to 3 decimals: a grid of about 110 m, so the saved point is at
// most ~50–70 m from the real one. The database rounds again (trigger in
// supabase/location_privacy.sql), so this holds even for other clients.

export const APPROX_RADIUS_M = 100;

export function roundCoord(value) {
  const n = Number(value);
  if (value === "" || value == null || Number.isNaN(n)) return null;
  return Math.round(n * 1000) / 1000;
}

// Short, non-identifying area name ("Brera, Milano") from a Nominatim address.
// House numbers and street names are left out on purpose.
export function areaLabel(address) {
  if (!address) return "";
  const area =
    address.suburb ||
    address.neighbourhood ||
    address.quarter ||
    address.city_district ||
    address.hamlet ||
    "";
  const city = address.city || address.town || address.village || address.municipality || "";
  return [area, city].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(", ");
}

import { currentLang } from "../i18n";

const NOMINATIM = "https://nominatim.openstreetmap.org";

// Place names in the app's language (e.g. "Milano" vs "Milan").
const langParam = () => `&accept-language=${encodeURIComponent(currentLang())}`;

// OpenStreetMap's free geocoder. Fine for low traffic; called only on an
// explicit user action (never per keystroke), per its usage policy.
export async function searchPlaces(query) {
  const url = `${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(query)}${langParam()}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("search-unavailable");
  const data = await res.json();
  return (data || []).map((r) => ({
    lat: Number(r.lat),
    lng: Number(r.lon),
    display: r.display_name,
    area: areaLabel(r.address),
  }));
}

export async function reverseArea(lat, lng) {
  try {
    const url = `${NOMINATIM}/reverse?format=jsonv2&zoom=14&addressdetails=1&lat=${lat}&lon=${lng}${langParam()}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return "";
    const data = await res.json();
    return areaLabel(data?.address);
  } catch {
    return "";
  }
}
