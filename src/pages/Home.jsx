import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { categoryOptions } from "../lib/constants";
import CategoryRow from "../components/CategoryRow";
import RequestsForYou from "../components/RequestsForYou";
import { BRAND } from "../config/brand";
import { useViewerPosition, taskDistanceKm } from "../lib/useViewerPosition";
import { getBlockedIds, withoutBlocked } from "../lib/safety";

import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const formatPrice = (min, max, currency = "EUR") => {
  if (min == null && max == null) return null;
  const cur = currency || "EUR";
  if (min != null && max != null) return `${min}-${max} ${cur}`;
  if (min != null) return `From ${min} ${cur}`;
  return `Up to ${max} ${cur}`;
};

function SetViewToUser({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.setView(position, 13);
  }, [position, map]);
  return null;
}

export default function Home() {
  const [tasks, setTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [tasksError, setTasksError] = useState("");

  const [user, setUser] = useState(null);

  // 1) Where the viewer is (shared with the other pages, asked once).
  const { position: userPosition, ready: geoReady } = useViewerPosition();
  const geoError =
    geoReady && !userPosition
      ? "We couldn't get your location, so distances aren't shown. The map starts in Milan."
      : null;

  // 2) Logged-in user + tasks
  useEffect(() => {
    const init = async () => {
      setLoadingTasks(true);
      setTasksError("");

      const { data: userData } = await supabase.auth.getUser();
      const user = userData?.user;
      setUser(user || null);

      const { data, error } = await supabase
        .from("tasks")
        .select(
          [
            "id",
            "user_id",
            "title",
            "description",
            "category",
            "status",
            "created_at",
            "price_min",
            "price_max",
            "currency",
            "barter",
            "is_negotiable",
            "max_distance_km",
            "location_text",
            "location_lat",
            "location_lng",
          ].join(", ")
        )
        .eq("status", "open")
        .order("created_at", { ascending: false });

      if (error) {
        setTasksError(error.message);
        setTasks([]);
      } else {
        setTasks(withoutBlocked(data || [], await getBlockedIds()));
      }

      setLoadingTasks(false);
    };

    init();
  }, []);

  const center = userPosition || [45.4642, 9.19];

  // 3) Group by category, nearest first when we know where the viewer is.
  const byDistance = userPosition
    ? [...tasks].sort(
        (a, b) =>
          (taskDistanceKm(a, userPosition) ?? Infinity) - (taskDistanceKm(b, userPosition) ?? Infinity)
      )
    : tasks;
  const groupedByCategory = byDistance.reduce((acc, task) => {
    const cat = task.category || "Other";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(task);
    return acc;
  }, {});

  const definedOrder = categoryOptions;
  const allCategories = Object.keys(groupedByCategory);

  const sortedCategories = allCategories.sort((a, b) => {
    const indexA = definedOrder.indexOf(a);
    const indexB = definedOrder.indexOf(b);

    if (indexA === -1 && indexB === -1) return a.localeCompare(b);
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });

  return (
    <div style={styles.container}>
      {/* Hero */}
      <section style={styles.hero}>
        <div style={styles.heroOverlay} />

        <h1 style={styles.heroTitle}>{BRAND.name}</h1>
        <p style={styles.heroSubtitle}>{BRAND.tagline}</p>

        {!user?.id ? (
          <p style={styles.heroSubtitle}>
            Post a task in seconds and get help from people nearby.
          </p>
        ) : (
          <p style={styles.heroSubtitle}>
            Welcome back to your local help hub. Create or answer tasks in your area.
          </p>
        )}

        {!user?.id ? (
          <Link to="/signup" style={styles.ctaLink}>
            <button style={styles.ctaButton}>Create Your First Task</button>
          </Link>
        ) : (
          <Link to="/add-task" style={styles.ctaLink}>
            <button style={styles.ctaButton}>Create a New Task</button>
          </Link>
        )}
      </section>

      <RequestsForYou />

      {geoError && <p style={styles.error}>{geoError}</p>}
      {tasksError && <p style={styles.error}>Error loading tasks: {tasksError}</p>}

      {/* Category rows */}
      <section style={{ marginTop: "2rem" }}>
        {loadingTasks ? (
          <p>Loading tasks…</p>
        ) : sortedCategories.length === 0 ? (
          <p>No tasks yet. Be the first one to create a task!</p>
        ) : (
          sortedCategories.map((category) => (
            <CategoryRow
              key={category}
              title={category}
              tasks={groupedByCategory[category]}
              user={user}
              viewerPos={userPosition}
            />
          ))
        )}
      </section>

      {/* Map */}
      <h2 style={styles.mapTitle}>Map of tasks</h2>
      <div style={styles.mapWrapper}>
        <MapContainer center={center} zoom={13} style={styles.map}>
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />

          {userPosition && (
            <>
              <Marker position={userPosition}>
                <Popup>You are here</Popup>
              </Marker>
              <SetViewToUser position={userPosition} />
            </>
          )}

          {tasks
            .filter((task) => task.location_lat && task.location_lng)
            .map((task) => {
              const priceLabel = formatPrice(task.price_min, task.price_max, task.currency);
              return (
                <Marker key={task.id} position={[task.location_lat, task.location_lng]}>
                  <Popup>
                    <strong>{task.title}</strong>
                    <br />
                    {task.category && (
                      <>
                        <span>Category: {task.category}</span>
                        <br />
                      </>
                    )}
                    {priceLabel && (
                      <>
                        <span>Price: {priceLabel}</span>
                        <br />
                      </>
                    )}
                    {task.location_text && <span>Area: {task.location_text}</span>}
                  </Popup>
                </Marker>
              );
            })}
        </MapContainer>
      </div>
    </div>
  );
}

const styles = {
  container: {
    maxWidth: "1200px",
    margin: "0 auto",
    padding: "1rem",
    fontFamily: "'Poppins', sans-serif",
  },
  hero: {
    position: "relative",
    textAlign: "center",
    padding: "4rem 1rem",
    borderRadius: "12px",
    marginBottom: "2rem",
    color: "#fff",
    overflow: "hidden",
    background: "linear-gradient(135deg, #6a11cb, #2575fc)",
  },
  heroOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: "80px",
    background: "url('https://www.svgrepo.com/show/31146/wave.svg') bottom / cover no-repeat",
  },
  heroTitle: {
    fontSize: "3rem",
    marginBottom: "0.5rem",
    zIndex: 2,
    position: "relative",
  },
  heroSubtitle: {
    fontSize: "1.2rem",
    maxWidth: "700px",
    margin: "0 auto",
    zIndex: 2,
    position: "relative",
  },
  ctaLink: {
    textDecoration: "none",
    zIndex: 2,
    position: "relative",
    display: "inline-block",
  },
  ctaButton: {
    marginTop: "1.5rem",
    padding: "0.75rem 2rem",
    fontSize: "1rem",
    border: "none",
    borderRadius: "25px",
    background: "#fff",
    color: "#2575fc",
    cursor: "pointer",
    fontWeight: "bold",
    boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
    transition: "transform 0.2s, box-shadow 0.2s",
  },
  error: { color: "#b45309", textAlign: "center" },
  mapTitle: { textAlign: "center", marginTop: "2.5rem", fontSize: "1.8rem" },
  mapWrapper: {
    height: "400px",
    width: "100%",
    borderRadius: "8px",
    overflow: "hidden",
    marginTop: "1rem",
    marginBottom: "2rem",
  },
  map: { height: "100%", width: "100%" },
};
