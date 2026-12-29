import { useState, useEffect } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { Geolocation } from "@capacitor/geolocation";
import { supabase } from "../lib/supabaseClient";
import { useT, useLabels } from "../i18n";
import { formatPrice } from "../i18n/format";

function SetViewToUser({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.setView(position, 13);
    }
  }, [position, map]);
  return null;
}

export default function MapPage() {
  const t = useT();
  const labels = useLabels();
  const [userPosition, setUserPosition] = useState(null);
  const [geoError, setGeoError] = useState(null);

  const [tasks, setTasks] = useState([]);
  const [tasksError, setTasksError] = useState("");
  const [tasksLoading, setTasksLoading] = useState(true);

  // 1️⃣ Get user location (native permission prompt on iOS/Android, browser API on web)
  useEffect(() => {
    let cancelled = false;

    Geolocation.getCurrentPosition()
      .then((pos) => {
        if (cancelled) return;
        const { latitude, longitude } = pos.coords;
        setUserPosition([latitude, longitude]);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setGeoError(t("map.noLocation"));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // 2️⃣ Fetch tasks from Supabase (with lat/lng)
  useEffect(() => {
    const fetchTasks = async () => {
      setTasksLoading(true);
      setTasksError("");

      const { data, error } = await supabase
        .from("tasks")
        .select(
          "id, user_id, title, description, category, price_min, price_max, currency, location_lat, location_lng, created_at, status"
        )
        .eq("status", "open")
        .not("location_lat", "is", null)
        .not("location_lng", "is", null);

      if (error) {
        setTasksError(error.message);
        setTasks([]);
      } else {
        setTasks(data || []);
      }

      setTasksLoading(false);
    };

    fetchTasks();
  }, []);

  // 3️⃣ Center map: user position if available, otherwise Milan (demo)
  const center = userPosition || [45.4642, 9.1900];

  return (
    <div className="container">
      <h2>{t("map.title")}</h2>

      {geoError && <p style={{ color: "red" }}>{geoError}</p>}
      {tasksError && <p style={{ color: "red" }}>{t("home.loadError", { error: tasksError })}</p>}

      <div style={{ height: "500px", width: "100%", marginTop: "1rem" }}>
        <MapContainer
          center={center}
          zoom={13}
          scrollWheelZoom={true}
          style={{ height: "100%", width: "100%" }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />

          {/* User position marker */}
          {userPosition && (
            <>
              <Marker position={userPosition}>
                <Popup>{t("map.you")}</Popup>
              </Marker>
              <SetViewToUser position={userPosition} />
            </>
          )}

          {/* Task markers */}
          {tasks.map((task) => {
            const priceLabel = formatPrice(t, task);
            return (
              <Marker
                key={task.id}
                position={[task.location_lat, task.location_lng]}
              >
                <Popup>
                  <strong>{task.title}</strong>
                  <br />
                  {task.category && <span>{t("home.popupCategory", { value: labels.category(task.category) })}<br /></span>}
                  {priceLabel && <span>{t("home.popupPrice", { value: priceLabel })}</span>}
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      {!userPosition && !geoError && (
        <p style={{ marginTop: "1rem" }}>{t("map.locating")}</p>
      )}
      {tasksLoading && (
        <p style={{ marginTop: "0.5rem" }}>{t("map.loading")}</p>
      )}
    </div>
  );
}
