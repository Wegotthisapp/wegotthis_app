import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { categoryOptions } from "../lib/constants";
import TaskCard from "../components/TaskCard";
import { useAuth } from "../auth/useAuth";
import { useViewerPosition, taskDistanceKm } from "../lib/useViewerPosition";
import { getBlockedIds, withoutBlocked } from "../lib/safety";
import { useT, useLabels } from "../i18n";

export default function Tasks() {
  const { user } = useAuth();
  const t = useT();
  const labels = useLabels();
  const { position } = useViewerPosition();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");

      let query = supabase
        .from("tasks")
        .select(
          "id, user_id, title, description, category, status, price_min, price_max, currency, created_at, location_text, location_lat, location_lng"
        )
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(100);

      if (selectedCategory) query = query.eq("category", selectedCategory);

      const { data, error } = await query;

      if (error) {
        setError(error.message);
        setTasks([]);
      } else {
        setTasks(withoutBlocked(data || [], await getBlockedIds()));
      }

      setLoading(false);
    })();
  }, [selectedCategory]);

  // Nearest first when we know where the viewer is; otherwise newest first.
  const sorted = useMemo(() => {
    if (!position) return tasks;
    return [...tasks].sort(
      (a, b) => (taskDistanceKm(a, position) ?? Infinity) - (taskDistanceKm(b, position) ?? Infinity)
    );
  }, [tasks, position]);

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "1.5rem 1rem" }}>
      <h2 style={{ marginBottom: "0.25rem" }}>{t("browse.title")}</h2>
      <p style={{ marginTop: 0, marginBottom: "1rem", color: "#64748b", fontSize: "0.9rem" }}>
        {position ? t("browse.nearest") : t("browse.newest")}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.25rem" }}>
        <button
          onClick={() => setSelectedCategory("")}
          style={chip(selectedCategory === "")}
        >
          {t("browse.all")}
        </button>
        {categoryOptions.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(selectedCategory === cat ? "" : cat)}
            style={chip(selectedCategory === cat)}
          >
            {labels.category(cat)}
          </button>
        ))}
      </div>


      {error && <p style={{ color: "red" }}>{error}</p>}

      {loading ? (
        <p>{t("home.loading")}</p>
      ) : tasks.length === 0 ? (
        <p style={{ color: "#475569" }}>{t("browse.empty")}</p>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: "1rem",
          }}
        >
          {sorted.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              isOwn={!!user?.id && task.user_id === user.id}
              user={user}
              viewerPos={position}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function chip(active) {
  return {
    padding: "0.4rem 0.85rem",
    borderRadius: "999px",
    border: active ? "1.5px solid #1d4ed8" : "1px solid #d1d5db",
    background: active ? "#eff6ff" : "white",
    color: active ? "#1d4ed8" : "#374151",
    fontWeight: active ? 700 : 500,
    cursor: "pointer",
    fontSize: "0.85rem",
  };
}
