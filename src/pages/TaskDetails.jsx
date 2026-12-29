import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useAuth } from "../auth/useAuth";
import { MapContainer, TileLayer, Circle } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { APPROX_RADIUS_M } from "../lib/geo";
import { useViewerPosition, taskDistanceKm } from "../lib/useViewerPosition";
import { useT, useLabels, useDates } from "../i18n";
import { formatAway, formatPrice, statusLabel } from "../i18n/format";
import SafetyActions from "../components/SafetyActions";


export default function TaskDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const t = useT();
  const labels = useLabels();
  const { dateTime } = useDates();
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
        setErrorMsg("notFound");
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


  if (errorMsg)
    return (
      <div style={{ padding: 16 }}>
        {errorMsg === "notFound" ? t("details.notFound") : t("details.error", { error: errorMsg })}
      </div>
    );
  if (!task) return <div style={{ padding: 16 }}>{t("common.loading")}</div>;

  const distanceLabel = formatAway(t, taskDistanceKm(task, position));
  const displayName = poster?.full_name || poster?.id?.slice(0, 8) || t("common.someone");
  const avatarInitial = displayName.charAt(0).toUpperCase();

  return (
    <div style={{ padding: 16, maxWidth: 900, margin: "0 auto" }}>
      {/* Header */}
      <div className="task-details-header">
        <div>
          <h2 style={{ marginBottom: 8 }}>{task.title}</h2>
          <div style={{ opacity: 0.8, marginBottom: 8 }}>
            <span>{t("details.status", { value: statusLabel(t, task.status) })}</span> ·{" "}
            <span>{t("details.category", { value: labels.category(task.category) })}</span>
          </div>
          {task.created_at && (
            <div style={{ opacity: 0.7, fontSize: 14 }}>
              {t("details.posted", { value: dateTime(task.created_at) })}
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
                  {t("details.edit")}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate("/chat")}
                style={{ padding: "10px 14px", cursor: "pointer" }}
              >
                {t("details.viewChats")}
              </button>
              <div style={{ fontSize: 14, opacity: 0.8 }}>{t("details.yours")}</div>
            </>
          ) : (
            <button
              type="button"
              onClick={goToChat}
              style={{ padding: "10px 14px", cursor: "pointer" }}
            >
              {t("card.chat")}
            </button>
          )}

          <button
            type="button"
            onClick={() => navigate(-1)}
            style={{ padding: "10px 14px", cursor: "pointer" }}
          >
            {t("common.back")}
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
          <h3 style={{ marginTop: 0 }}>{t("details.details")}</h3>

          <p style={{ whiteSpace: "pre-wrap" }}>
            {task.description || t("details.noDescription")}
          </p>

          <div style={{ marginTop: 12 }}>
            <strong>{t("details.compensation")} </strong>
            <span>
              {formatPrice(t, task)} {task.is_negotiable ? t("price.negotiable") : ""}
            </span>
          </div>

          <div style={{ marginTop: 12 }}>
            <strong>{t("details.location")} </strong>
            {task.location_text ? <span>{task.location_text}</span> : <span>{t("details.notSpecified")}</span>}
          </div>

          {distanceLabel && (
            <div style={{ marginTop: 12 }}>
              <strong>{t("details.distance")} </strong>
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
                {t("details.approx")}
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 12, fontSize: 14, opacity: 0.7 }}>{t("details.noLocation")}</div>
          )}
        </div>

        {/* Right: Poster */}
        <div style={{ border: "1px solid #eee", borderRadius: 12, padding: 16 }}>
          <h3 style={{ marginTop: 0 }}>{t("details.postedBy")}</h3>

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
                  {t("details.viewProfile")}
                </button>
              </div>
            </>
          ) : (
            <div style={{ fontSize: 14, opacity: 0.8 }}>{t("details.noPoster")}</div>
          )}
        </div>
      </div>
    </div>
  );
}
