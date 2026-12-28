import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../auth/useAuth";
import { MapContainer, TileLayer, Circle } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { APPROX_RADIUS_M } from "../lib/geo";
import { useViewerPosition, taskDistanceKm, formatAway } from "../lib/useViewerPosition";
import SafetyActions from "../components/SafetyActions";

const formatCompensation = (task) => {
  if (task.barter) return "Barter";
  if (task.price_min == null && task.price_max == null) return "Price to be discussed";
  const cur = task.currency || "EUR";
  if (task.price_min != null && task.price_max != null)
    return `${task.price_min}–${task.price_max} ${cur}`;
  if (task.price_min != null) return `From ${task.price_min} ${cur}`;
  return `Up to ${task.price_max} ${cur}`;
};

export default function TaskDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { position } = useViewerPosition();

  const [task, setTask] = useState(null);
  const [poster, setPoster] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    (async () => {
      setErrorMsg("");
      setTask(null);
      setPoster(null);

      // 1) Load task (MVP-aligned fields)
      const { data: taskData, error: taskErr } = await supabase
        .from("tasks")
        .select(
          [
            "id",
            "user_id",
            "title",
            "description",
            "status",
            "category",
            "created_at",
            "barter",
            "is_negotiable",
            "price_min",
            "price_max",
            "currency",
            "location_text",
            "location_lat",
            "location_lng",
          ].join(", ")
        )
        .eq("id", id)
        .maybeSingle();

      if (taskErr) {
        console.error("TaskDetails fetch error:", taskErr);
        setErrorMsg(taskErr.message);
        return;
      }
      if (!taskData) {
        setErrorMsg("Task not found (no row returned)");
        return;
      }

      setTask(taskData);

      // 2) Load poster from public view
      const { data: profileData, error: profileErr } = await supabase
        .from("public_profiles")
        .select("id, full_name, avatar_url")
        .eq("id", taskData.user_id)
        .maybeSingle();

      if (profileErr) {
        console.error("Poster profile fetch error:", profileErr);
      } else {
        setPoster(profileData || null);
      }
    })();
  }, [id]);

  const isMyTask = useMemo(() => {
    return !!user?.id && !!task?.user_id && user.id === task.user_id;
  }, [user?.id, task?.user_id]);

  const goToChat = () => {
    if (!user?.id) {
      navigate("/login");
      return;
    }
    if (!task?.id || !task?.user_id) return;
    navigate(`/chat/task/${task.id}/user/${task.user_id}`);
  };


  if (errorMsg) return <div style={{ padding: 16 }}>Error: {errorMsg}</div>;
  if (!task) return <div style={{ padding: 16 }}>Loading…</div>;

  const distanceLabel = formatAway(taskDistanceKm(task, position));
  const displayName = poster?.full_name || poster?.id?.slice(0, 8) || "Anonymous";
  const avatarInitial = displayName.charAt(0).toUpperCase();

  return (
    <div style={{ padding: 16, maxWidth: 900, margin: "0 auto" }}>
      {/* Header */}
      <div className="task-details-header">
        <div>
          <h2 style={{ marginBottom: 8 }}>{task.title}</h2>
          <div style={{ opacity: 0.8, marginBottom: 8 }}>
            <span>Status: {task.status}</span> · <span>Category: {task.category}</span>
          </div>
          {task.created_at && (
            <div style={{ opacity: 0.7, fontSize: 14 }}>
              Posted: {new Date(task.created_at).toLocaleString()}
            </div>
          )}
        </div>

        <div className="task-details-actions">
          {isMyTask ? (
            <>
              {(task.status || "open") === "open" && (
                <button
                  type="button"
                  onClick={() => navigate(`/task/${task.id}/edit`)}
                  style={{ padding: "10px 14px", cursor: "pointer" }}
                >
                  Edit task
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate("/chat")}
                style={{ padding: "10px 14px", cursor: "pointer" }}
              >
                View chats
              </button>
              <div style={{ fontSize: 14, opacity: 0.8 }}>This is your task.</div>
            </>
          ) : (
            <button
              type="button"
              onClick={goToChat}
              style={{ padding: "10px 14px", cursor: "pointer" }}
            >
              Chat with this person
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate(-1)}
            style={{ padding: "10px 14px", cursor: "pointer" }}
          >
            Back
          </button>
          {!isMyTask && (
            <SafetyActions
              userId={task.user_id}
              userName={poster?.full_name}
              taskId={task.id}
              showBlock={false}
              compact
            />
          )}
        </div>
      </div>

      <hr style={{ margin: "16px 0" }} />

      <div className="task-details-grid">
        {/* Left: Task */}
        <div style={{ border: "1px solid #eee", borderRadius: 12, padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>Details</h3>

          <p style={{ whiteSpace: "pre-wrap" }}>
            {task.description || "No description provided."}
          </p>

          <div style={{ marginTop: 12 }}>
            <strong>Compensation: </strong>
            <span>
              {formatCompensation(task)} {task.is_negotiable ? "(negotiable)" : ""}
            </span>
          </div>

          <div style={{ marginTop: 12 }}>
            <strong>Location: </strong>
            {task.location_text ? <span>{task.location_text}</span> : <span>Not specified</span>}
          </div>

          {distanceLabel && (
            <div style={{ marginTop: 12 }}>
              <strong>Distance: </strong>
              <span>{distanceLabel}</span>
            </div>
          )}

          {task.location_lat != null && task.location_lng != null ? (
            <div style={{ marginTop: 12 }}>
              <div style={{ height: 220, borderRadius: 12, overflow: "hidden", border: "1px solid #eee" }}>
                <MapContainer
                  center={[task.location_lat, task.location_lng]}
                  zoom={15}
                  scrollWheelZoom={false}
                  style={{ height: "100%", width: "100%" }}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  <Circle
                    center={[task.location_lat, task.location_lng]}
                    radius={APPROX_RADIUS_M * 1.5}
                    pathOptions={{ color: "#2563eb", fillOpacity: 0.2 }}
                  />
                </MapContainer>
              </div>
              <div style={{ fontSize: 13, opacity: 0.7, marginTop: 6 }}>
                Approximate area. The exact address is shared in the chat.
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 12, fontSize: 14, opacity: 0.7 }}>No location set.</div>
          )}
        </div>

        {/* Right: Poster */}
        <div style={{ border: "1px solid #eee", borderRadius: 12, padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>Posted by</h3>

          {poster ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: "50%",
                    background: "#f2f2f2",
                    overflow: "hidden",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700,
                  }}
                >
                  {poster.avatar_url ? (
                    <img
                      src={poster.avatar_url}
                      alt="avatar"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    avatarInitial
                  )}
                </div>

                <div>
                  <div style={{ fontWeight: 700 }}>{displayName}</div>
                </div>
              </div>

              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => navigate(`/profile/${poster.id}`)}
                  style={{ padding: "10px 14px", cursor: "pointer", width: "100%" }}
                >
                  View profile
                </button>
              </div>
            </>
          ) : (
            <div style={{ fontSize: 14, opacity: 0.8 }}>Poster info not available yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
