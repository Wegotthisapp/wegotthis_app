import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Circle, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { Geolocation } from "@capacitor/geolocation";
import { APPROX_RADIUS_M, reverseArea, roundCoord, searchPlaces } from "../lib/geo";

const DEFAULT_CENTER = [45.4642, 9.19]; // Milan

function ClickToPlace({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// Re-centre only when the chosen point changes (not on every re-render,
// which would snap the map back while the user is panning or typing).
function FollowPoint({ point }) {
  const map = useMap();
  const lat = point?.[0];
  const lng = point?.[1];
  useEffect(() => {
    if (lat != null && lng != null) map.setView([lat, lng], Math.max(map.getZoom(), 14));
  }, [lat, lng, map]);
  return null;
}

// Lets the poster set an APPROXIMATE task location three ways: current
// position, address/postcode search, or tapping the map. Only a rounded point
// (~100 m) is ever passed up, so the exact home address is never saved.
export default function LocationPicker({
  lat,
  lng,
  label,
  onChange,
  title = "Where is the task?",
  hint = `Only an approximate area (about ${APPROX_RADIUS_M} m) is shown to others. Your exact address is never saved — share it in the chat once you've picked a helper.`,
  showLabel = true,
  radiusKm = null,
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const point = lat != null && lng != null && lat !== "" && lng !== "" ? [Number(lat), Number(lng)] : null;

  const setPoint = async (rawLat, rawLng, area) => {
    const rLat = roundCoord(rawLat);
    const rLng = roundCoord(rawLng);
    // Fill in an area name if the poster hasn't typed one.
    const nextLabel = label || area || (await reverseArea(rLat, rLng));
    onChange({ lat: rLat, lng: rLng, label: nextLabel });
  };

  const useMyLocation = async () => {
    setBusy("locating");
    setError("");
    try {
      const pos = await Geolocation.getCurrentPosition();
      await setPoint(pos.coords.latitude, pos.coords.longitude);
    } catch (err) {
      setError(err?.message || "Could not get your location. Search an address or tap the map instead.");
    } finally {
      setBusy("");
    }
  };

  const runSearch = async (e) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setBusy("searching");
    setError("");
    try {
      const found = await searchPlaces(query.trim());
      setResults(found);
      if (!found.length) setError("No places found. Try a street, area or postcode.");
    } catch (err) {
      setError(err?.message || "Search failed.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div style={box}>
      <div style={{ fontWeight: 700 }}>{title}</div>
      <div style={hintStyle}>{hint}</div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={useMyLocation} disabled={!!busy} style={primaryBtn}>
          {busy === "locating" ? "Getting location…" : "Use my approximate location"}
        </button>
        {point && (
          <button
            type="button"
            onClick={() => onChange({ lat: null, lng: null, label })}
            style={secondaryBtn}
          >
            Remove location
          </button>
        )}
      </div>

      {/* Not a nested <form>: this sits inside the task form. */}
      <div style={{ display: "flex", gap: 8 }}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") runSearch(e);
          }}
          placeholder="Search a street, area or postcode"
          style={{ ...input, flex: 1 }}
        />
        <button type="button" onClick={runSearch} disabled={!!busy || !query.trim()} style={secondaryBtn}>
          {busy === "searching" ? "Searching…" : "Search"}
        </button>
      </div>

      {results.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {results.map((r, i) => (
            <button
              key={`${r.lat},${r.lng},${i}`}
              type="button"
              onClick={() => {
                setResults([]);
                setPoint(r.lat, r.lng, r.area);
              }}
              style={resultBtn}
            >
              {r.display}
            </button>
          ))}
        </div>
      )}

      {error && <div style={{ color: "#b91c1c", fontSize: 14 }}>{error}</div>}

      <div style={hintStyle}>Or tap the map to place the area.</div>
      <div style={{ height: 240, borderRadius: 10, overflow: "hidden", border: "1px solid #e2e8f0" }}>
        <MapContainer center={point || DEFAULT_CENTER} zoom={point ? 15 : 12} style={{ height: "100%", width: "100%" }}>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickToPlace onPick={(a, b) => setPoint(a, b)} />
          <FollowPoint point={point} />
          {point && radiusKm > 0 && (
            <Circle center={point} radius={radiusKm * 1000} pathOptions={{ color: "#059669", fillOpacity: 0.06, weight: 1 }} />
          )}
          {point && (
            <Circle center={point} radius={APPROX_RADIUS_M} pathOptions={{ color: "#2563eb", fillOpacity: 0.2 }} />
          )}
        </MapContainer>
      </div>

      {showLabel && (
      <label style={{ display: "block" }}>
        Area name shown on the task (optional)
        <input
          type="text"
          placeholder="e.g. Brera, Milano"
          value={label || ""}
          onChange={(e) => onChange({ lat, lng, label: e.target.value })}
          style={{ ...input, marginTop: 6 }}
        />
      </label>
      )}
    </div>
  );
}

const box = {
  border: "1px solid #e2e8f0",
  borderRadius: 10,
  padding: 12,
  backgroundColor: "#f8fafc",
  display: "flex",
  flexDirection: "column",
  gap: 10,
};
const hintStyle = { fontSize: 13, color: "#475569" };
const input = { width: "100%", padding: "0.65rem", borderRadius: 8, border: "1px solid #ddd", fontSize: "1rem", boxSizing: "border-box" };
const primaryBtn = {
  padding: "0.6rem 0.9rem",
  borderRadius: 8,
  border: "1px solid #1d4ed8",
  backgroundColor: "white",
  color: "#1d4ed8",
  cursor: "pointer",
  fontWeight: 600,
};
const secondaryBtn = {
  padding: "0.6rem 0.9rem",
  borderRadius: 8,
  border: "1px solid #cbd5e1",
  backgroundColor: "white",
  color: "#0f172a",
  cursor: "pointer",
};
const resultBtn = {
  textAlign: "left",
  padding: "8px 10px",
  borderRadius: 8,
  border: "1px solid #e2e8f0",
  background: "white",
  cursor: "pointer",
  fontSize: 14,
};
