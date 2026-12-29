import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { categoryOptions, toolsOptions } from "../lib/constants";
import LocationPicker from "../components/LocationPicker";
import { PROFILE_SAVED_EVENT } from "../components/MatchNotifier";
import { HELPER_TRAITS, RADIUS_CHOICES } from "../lib/matching";
import { roundCoord } from "../lib/geo";
import { cancelTask, loadReviewsFor } from "../lib/taskFlow";
import { Stars } from "../components/TaskFlowPanel";
import AccountSettings from "../components/AccountSettings";
import { useT, useLabels, useDates } from "../i18n";
import { statusLabel } from "../i18n/format";
import { usePhoneVerified } from "../lib/phone";
import { Link } from "react-router-dom";

export default function Profile() {
  const t = useT();
  const labels = useLabels();
  const { date } = useDates();
  const phoneVerified = usePhoneVerified();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [helperCategories, setHelperCategories] = useState([]);
  const [helperTools, setHelperTools] = useState([]);
  const [maxRadiusKm, setMaxRadiusKm] = useState(5);
  const [customTool, setCustomTool] = useState("");
  const [helperLat, setHelperLat] = useState(null);
  const [helperLng, setHelperLng] = useState(null);
  const [helperTraits, setHelperTraits] = useState([]);
  const [notifyMatches, setNotifyMatches] = useState(true);
  const [availableUntil, setAvailableUntil] = useState(null);
  const [availabilityNotice, setAvailabilityNotice] = useState("");
  const [availabilityText, setAvailabilityText] = useState("");
  const [availableGeneral, setAvailableGeneral] = useState(false);
  const [timeSlots, setTimeSlots] = useState({
    mornings: false,
    weekday_evenings: false,
    weekends: false,
  });
  const [isProfessional, setIsProfessional] = useState(false);

  const [rating, setRating] = useState(0);
  const [numReviews, setNumReviews] = useState(0);

  const [createdTasks, setCreatedTasks] = useState([]);
  const [helpedTasks, setHelpedTasks] = useState([]);
  const [tasksError, setTasksError] = useState("");
  const [taskActionError, setTaskActionError] = useState("");
  const [taskActionNotice, setTaskActionNotice] = useState("");
  const [userId, setUserId] = useState(null);
  const [myReviews, setMyReviews] = useState([]);
  const [userEmail, setUserEmail] = useState("");

  useEffect(() => {
    const fetchProfile = async () => {
      setLoading(true);
      setError("");

      const { data: userData, error: userError } = await supabase.auth.getUser();
      const user = userData?.user;
      if (userError || !user) {
        setError(t("profile.notLoggedIn"));
        setLoading(false);
        return;
      }
      setUserId(user.id);
      loadReviewsFor(user.id).then(setMyReviews);
      setUserEmail(user.email || "");

      const { data, error } = await supabase
        .from("profiles")
        .select(
          "full_name, avatar_url, helper_categories, helper_tools, max_radius_km, availability, is_professional, rating_as_helper, num_helper_reviews, helper_lat, helper_lng, helper_traits, notify_matches, available_until"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        setError(error.message);
      } else if (data) {
        setFullName(data.full_name || "");
        setAvatarUrl(data.avatar_url || "");
        setHelperCategories(data.helper_categories || []);
        setHelperTools(data.helper_tools || []);
        if (data.max_radius_km != null) setMaxRadiusKm(Number(data.max_radius_km));
        const availability = parseAvailability(data.availability);
        setAvailabilityText(availability.note);
        setAvailableGeneral(availability.general);
        setTimeSlots({
          mornings: availability.mornings,
          weekday_evenings: availability.weekday_evenings,
          weekends: availability.weekends,
        });
        setIsProfessional(Boolean(data.is_professional));
        setHelperLat(data.helper_lat ?? null);
        setHelperLng(data.helper_lng ?? null);
        setHelperTraits(data.helper_traits || []);
        setNotifyMatches(data.notify_matches !== false);
        setAvailableUntil(data.available_until ?? null);
        setRating(data.rating_as_helper || 0);
        setNumReviews(data.num_helper_reviews || 0);
      }

      await fetchTaskLists(user.id);
      setLoading(false);
    };

    fetchProfile();
  }, []);

  const fetchTaskLists = async (uid) => {
    setTasksError("");

    // Tasks created by the user
    const { data: created, error: createdErr } = await supabase
      .from("tasks")
      .select("id, user_id, title, category, created_at, status, assigned_helper_id")
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(100);

    if (createdErr) {
      setTasksError(createdErr.message);
      setCreatedTasks([]);
    } else {
      // Show the helper's name instead of an id.
      const helperIds = [...new Set((created || []).map((t) => t.assigned_helper_id).filter(Boolean))];
      let nameById = new Map();
      if (helperIds.length) {
        const { data: people } = await supabase
          .from("public_profiles")
          .select("id, full_name")
          .in("id", helperIds);
        nameById = new Map((people || []).map((p) => [p.id, p.full_name]));
      }
      setCreatedTasks(
        (created || []).map((t) => ({
          ...t,
          helper_name: t.assigned_helper_id ? nameById.get(t.assigned_helper_id) || null : null,
        }))
      );
    }

    // Tasks the user helped with — alias created_at -> assigned_at, and use user_id
    const { data: helped, error: helpedErr } = await supabase
      .from("task_assignments")
      .select(`
        id,
        assigned_at:created_at,
        tasks:task_id ( id, user_id, title, category, created_at, status, assigned_helper_id )
      `)
      .eq("user_id", uid)
      .in("status", ["assigned", "completed"])
      .order("created_at", { ascending: false })
      .limit(100);

    if (helpedErr) {
      setTasksError((prev) =>
        prev ? `${prev} | ${helpedErr.message}` : helpedErr.message
      );
      setHelpedTasks([]);
    } else {
      const flattened = (helped || [])
        .map((row) => ({
          ...(row.tasks || {}),
          assigned_at: row.assigned_at,
        }))
        .filter((t) => t.id);
      setHelpedTasks(flattened);
    }
  };

  const refreshTasks = async () => {
    if (!userId) return;
    await fetchTaskLists(userId);
  };

  const handleTaskDelete = async (taskId) => {
    if (!userId) return;
    setTaskActionError("");
    setTaskActionNotice("");

    if (!window.confirm(t("profile.confirmDelete"))) return;

    // task_offers and conversation_tasks are CASCADE-deleted with the task;
    // messages keep their history (their task_id is set to NULL by the DB).
    const { error: taskError } = await supabase
      .from("tasks")
      .delete()
      .eq("id", taskId)
      .eq("user_id", userId);

    if (taskError) {
      setTaskActionError(taskError.message);
      return;
    }

    setTaskActionNotice(t("profile.deleted"));
    refreshTasks();
  };

  const handleTaskCancel = async (taskId) => {
    if (!userId) return;
    setTaskActionError("");
    setTaskActionNotice("");

    if (!window.confirm(t("profile.confirmCancel"))) return;
    try {
      await cancelTask(taskId);
    } catch (e) {
      setTaskActionError(e.message);
      return;
    }

    setTaskActionNotice(t("profile.cancelledNotice"));
    refreshTasks();
  };

  const toggleChip = (value, listSetter, list) => {
    listSetter(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  };

  const addCustomTool = () => {
    const trimmed = customTool.trim();
    if (trimmed && !helperTools.includes(trimmed)) {
      setHelperTools([...helperTools, trimmed]);
    }
    setCustomTool("");
  };

  // Tools the user added themselves, shown alongside the standard options.
  const allToolOptions = [
    ...toolsOptions,
    ...helperTools.filter((tool) => !toolsOptions.includes(tool)),
  ];

  // "Just this time" availability is saved right away, without the main Save.
  const saveAvailableNow = async (value) => {
    let until = null;
    if (typeof value === "number") until = new Date(Date.now() + value * 3600 * 1000);
    if (value === "today") {
      until = new Date();
      until.setHours(23, 59, 0, 0);
    }
    const iso = until ? until.toISOString() : null;
    setAvailabilityNotice("");
    const { error } = await supabase.rpc("save_my_profile", { p: { available_until: iso } });
    if (error) {
      setAvailabilityNotice(t("profile.couldntSave", { error: error.message }));
      return;
    }
    setAvailableUntil(iso);
    setAvailabilityNotice(iso ? t("profile.savedAvailable") : t("profile.savedRegular"));
    window.dispatchEvent(new Event(PROFILE_SAVED_EVENT));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    const { data: userData, error: userError } = await supabase.auth.getUser();
    const user = userData?.user;
    if (userError || !user) {
      setError(t("profile.notLoggedIn"));
      setSaving(false);
      return;
    }

    // The name is public, so it must not be an email address.
    if (fullName.includes("@")) {
      alert(t("signup.notEmail"));
      setSaving(false);
      return;
    }

    const radius = Number(maxRadiusKm);

    const updates = {
      id: user.id,
      full_name: fullName,
      avatar_url: avatarUrl || null,
      helper_categories: helperCategories,
      helper_tools: helperTools,
      max_radius_km: Number.isFinite(radius) && radius >= 0 ? radius : null,
      availability: {
        general: availableGeneral,
        ...timeSlots,
        note: availabilityText.trim(),
      },
      is_professional: isProfessional,
      helper_lat: roundCoord(helperLat),
      helper_lng: roundCoord(helperLng),
      helper_traits: helperTraits,
      notify_matches: notifyMatches,
    };

    // Saved through a database function that only changes your own row and
    // only ordinary fields (see supabase/save_my_profile.sql).
    const { id: _id, ...fields } = updates;
    const { error } = await supabase.rpc("save_my_profile", { p: fields });

    if (error) {
      // Keep the form on screen so nothing typed is lost.
      alert(t("profile.saveFailed", { error: error.message }));
    } else {
      window.dispatchEvent(new Event(PROFILE_SAVED_EVENT));
      alert(t("profile.saved"));
    }

    setSaving(false);
  };

  if (loading) return <p>{t("profile.loading")}</p>;
  if (error) return <p style={{ color: "red" }}>{error}</p>;

  const openTasks = (createdTasks || []).filter(
    (task) => (task.status || "open") === "open"
  );
  const assignedTasks = (createdTasks || []).filter(
    (task) => task.status === "in_progress"
  );
  const doneTasks = (createdTasks || []).filter(
    (task) => task.status === "completed"
  );
  const cancelledTasks = (createdTasks || []).filter(
    (task) => task.status === "cancelled"
  );

  return (
    <div style={{ maxWidth: "700px", margin: "2rem auto", padding: "1rem" }}>
      <h2>{t("profile.title")}</h2>

      <div style={{ marginBottom: "1rem", color: "#555" }}>
        {userEmail && (
          <p style={{ margin: 0 }}>
            <strong>{t("profile.email")}</strong> {userEmail}
          </p>
        )}
        {phoneVerified != null && (
          <p style={{ margin: "0.25rem 0 0 0" }}>
            <strong>{t("phone.status")}</strong>{" "}
            {phoneVerified ? (
              <span style={{ color: "#15803d" }}>{t("phone.statusOk")}</span>
            ) : (
              <>
                {t("phone.statusNo")} · <Link to="/verify-phone">{t("phone.statusAction")}</Link>
              </>
            )}
          </p>
        )}
        <p style={{ margin: "0.25rem 0 0 0" }}>
          <strong>{t("profile.helperRating")}</strong>{" "}
          {rating ? t("profile.ratingValue", { rating: rating.toFixed(2), count: numReviews }) : t("profile.noReviews")}
        </p>
        <p style={{ margin: "0.4rem 0 0 0" }}>
          <strong>{t("profile.reviewsAbout")}</strong>{" "}
          {myReviews.length === 0 ? (
            t("profile.noneYet")
          ) : (
            <>
              <Stars value={myReviews.reduce((n, r) => n + r.rating, 0) / myReviews.length} />{" "}
              ({myReviews.length}) ·{" "}
              <a href={`/profile/${userId}`}>{t("profile.seePublic")}</a>
            </>
          )}
        </p>
      </div>

      <div style={summaryCard}>
        <h3 style={{ margin: "0 0 0.4rem 0" }}>{t("profile.summaryTitle")}</h3>
        <p style={{ margin: 0 }}>
          <strong>{t("profile.name")}</strong> {fullName || t("profile.notSet")}
        </p>
        <p style={{ margin: "0.2rem 0" }}>
          <strong>{t("profile.professional")}</strong> {isProfessional ? t("profile.yes") : t("profile.no")}
        </p>
        <p style={{ margin: "0.2rem 0" }}>
          <strong>{t("profile.categories")}</strong>{" "}
          {helperCategories.length ? helperCategories.map(labels.category).join(", ") : t("profile.noneYet")}
        </p>
        <p style={{ margin: "0.2rem 0" }}>
          <strong>{t("profile.tools")}</strong>{" "}
          {helperTools.length ? helperTools.map(labels.tool).join(", ") : t("profile.noneYet")}
        </p>
        <p style={{ margin: "0.2rem 0" }}>
          <strong>{t("profile.maxRadius")}</strong>{" "}
          {maxRadiusKm != null ? `${maxRadiusKm} km` : t("profile.notSet")}
        </p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <label>
          {t("profile.fullName")}
          <input
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            style={inputStyle}
            required
          />
        </label>

        <label>
          {t("profile.avatar")}
          <input
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            style={inputStyle}
            placeholder="https://…"
          />
        </label>

        <div>
          <label className="field-label">{t("profile.helperCategories")}</label>
          <div style={chipContainer}>
            {categoryOptions.map((cat) => {
              const selected = helperCategories.includes(cat);
              return (
                <button
                  type="button"
                  key={cat}
                  onClick={() => toggleChip(cat, setHelperCategories, helperCategories)}
                  className={`chip ${selected ? "chip--selected" : "chip--unselected"}`}
                >
                  {labels.category(cat)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="field-label">{t("profile.toolsYouHave")}</label>
          <div style={chipContainer}>
            {allToolOptions.map((tool) => {
              const selected = helperTools.includes(tool);
              return (
                <button
                  type="button"
                  key={tool}
                  onClick={() => toggleChip(tool, setHelperTools, helperTools)}
                  className={`chip ${selected ? "chip--selected" : "chip--unselected"}`}
                >
                  {labels.tool(tool)}
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
            <input
              value={customTool}
              onChange={(e) => setCustomTool(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomTool();
                }
              }}
              placeholder={t("profile.addTool")}
              style={{ ...inputStyle, marginTop: 0, flex: 1 }}
            />
            <button type="button" onClick={addCustomTool} style={smallButton}>
              {t("profile.add")}
            </button>
          </div>
        </div>

        {/* GET MATCHED: where, how far, what you're fine with, when */}
        <div id="get-matched" style={matchCard}>
          <h3 style={{ margin: 0 }}>{t("profile.matchTitle")}</h3>
          <p style={{ margin: 0, color: "#475569", fontSize: 14 }}>
            {t("profile.matchText")}
          </p>

          <LocationPicker
            lat={helperLat}
            lng={helperLng}
            label=""
            showLabel={false}
            radiusKm={Number(maxRadiusKm) || 0}
            title={t("profile.whereTitle")}
            hint={t("profile.whereHint")}
            onChange={({ lat, lng }) => {
              setHelperLat(lat);
              setHelperLng(lng);
            }}
          />

          <div>
            <label className="field-label">{t("profile.howFar")}</label>
            <div style={chipContainer}>
              {RADIUS_CHOICES.map((km) => (
                <button
                  type="button"
                  key={km}
                  onClick={() => setMaxRadiusKm(km)}
                  className={`chip ${Number(maxRadiusKm) === km ? "chip--selected" : "chip--unselected"}`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="field-label">{t("profile.fineWith")}</label>
            <div style={chipContainer}>
              {HELPER_TRAITS.map(({ key }) => (
                <button
                  type="button"
                  key={key}
                  onClick={() => toggleChip(key, setHelperTraits, helperTraits)}
                  className={`chip ${helperTraits.includes(key) ? "chip--selected" : "chip--unselected"}`}
                >
                  {t(`trait.${key}`)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="field-label">{t("profile.availableNow")}</label>
            <div style={{ fontSize: 13, color: "#475569", marginBottom: 6 }}>
              {availableUntil && Date.parse(availableUntil) > Date.now()
                ? t("profile.availableUntil", {
                    time: date(availableUntil, { weekday: "short", hour: "2-digit", minute: "2-digit" }),
                  })
                : t("profile.regularApply")}
            </div>
            <div style={chipContainer}>
              {[
                [t("profile.for2h"), 2],
                [t("profile.for4h"), 4],
                [t("profile.restOfToday"), "today"],
                [t("profile.off"), null],
              ].map(([label, value]) => (
                <button
                  type="button"
                  key={label}
                  onClick={() => saveAvailableNow(value)}
                  className="chip chip--unselected"
                >
                  {label}
                </button>
              ))}
            </div>
            {availabilityNotice && (
              <div style={{ fontSize: 13, color: "#166534", marginTop: 6 }}>{availabilityNotice}</div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input
              id="notify-matches"
              type="checkbox"
              checked={notifyMatches}
              onChange={(e) => {
                setNotifyMatches(e.target.checked);
                if (e.target.checked && typeof Notification !== "undefined" && Notification.permission === "default") {
                  Notification.requestPermission().catch(() => {});
                }
              }}
            />
            <label htmlFor="notify-matches" style={{ fontWeight: 600, cursor: "pointer" }}>
              {t("profile.notify")}
            </label>
          </div>
        </div>

        <label className="field-label">{t("profile.regularTimes")}</label>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-start",
            gap: 10,
            width: "100%",
            textAlign: "left",
          }}
        >
          <input
            type="checkbox"
            checked={availableGeneral}
            onChange={(e) => setAvailableGeneral(e.target.checked)}
          />
          <span
            style={{ fontWeight: 600, cursor: "pointer", textAlign: "left" }}
            onClick={() => setAvailableGeneral((v) => !v)}
          >
            {t("profile.generallyAvailable")}
          </span>
        </div>

        <div style={chipContainer}>
          {TIME_SLOTS.map(({ key }) => (
            <button
              type="button"
              key={key}
              onClick={() => setTimeSlots((prev) => ({ ...prev, [key]: !prev[key] }))}
              className={`chip ${timeSlots[key] ? "chip--selected" : "chip--unselected"}`}
            >
              {t(`profile.slot.${key}`)}
            </button>
          ))}
        </div>

        <label className="field-label">{t("profile.preferredTimes")}</label>
        <input
          className="text-input"
          type="text"
          value={availabilityText}
          onChange={(e) => setAvailabilityText(e.target.value)}
          placeholder={t("profile.preferredPlaceholder")}
        />

        <label className="field-label">{t("profile.professionalLabel")}</label>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-start",
            gap: 10,
            width: "100%",
            textAlign: "left",
          }}
        >
          <input
            type="checkbox"
            checked={isProfessional}
            onChange={(e) => setIsProfessional(e.target.checked)}
          />
          <span
            style={{ fontWeight: 600, cursor: "pointer", textAlign: "left" }}
            onClick={() => setIsProfessional((v) => !v)}
          >
            {t("profile.iAmPro")}
          </span>
        </div>

        {isProfessional && (
          <div className="field-block">
            <label className="field-label">{t("profile.certificates")}</label>
            <input className="file-input" type="file" multiple />
            <div className="help-text">
              {t("profile.certLater")}
            </div>
          </div>
        )}

        <button type="submit" disabled={saving} style={saveButton}>
          {saving ? t("profile.saving") : t("profile.save")}
        </button>
      </form>

      <OwnerTasksSection
        title={t("profile.openTasks")}
        color="#7c3aed"
        tasks={openTasks}
        emptyText={t("profile.noOpen")}
        onEdit={(taskId) => navigate(`/task/${taskId}/edit`)}
        onDelete={handleTaskDelete}
        onCancel={handleTaskCancel}
        onOpenChat={(task) => navigate(`/chat/task/${task.id}/user/${task.assigned_helper_id}`)}
      />
      <OwnerTasksSection
        title={t("profile.assigned")}
        color="#2563eb"
        tasks={assignedTasks}
        emptyText={t("profile.noAssigned")}
        onEdit={(taskId) => navigate(`/task/${taskId}/edit`)}
        onDelete={handleTaskDelete}
        onCancel={handleTaskCancel}
        onOpenChat={(task) => navigate(`/chat/task/${task.id}/user/${task.assigned_helper_id}`)}
      />
      <OwnerTasksSection
        title={t("profile.done")}
        color="#16a34a"
        tasks={doneTasks}
        emptyText={t("profile.noDone")}
        onEdit={(taskId) => navigate(`/task/${taskId}/edit`)}
        onDelete={handleTaskDelete}
        onCancel={handleTaskCancel}
        onOpenChat={(task) => navigate(`/chat/task/${task.id}/user/${task.assigned_helper_id}`)}
      />
      <OwnerTasksSection
        title={t("profile.cancelled")}
        color="#f97316"
        tasks={cancelledTasks}
        emptyText={t("profile.noCancelled")}
        onEdit={(taskId) => navigate(`/task/${taskId}/edit`)}
        onDelete={handleTaskDelete}
        onCancel={handleTaskCancel}
        onOpenChat={(task) => navigate(`/chat/task/${task.id}/user/${task.assigned_helper_id}`)}
      />

      <TasksSection
        title={t("profile.helped")}
        color="#1d4ed8"
        tasks={helpedTasks}
        emptyText={t("profile.noHelped")}
        onOpen={(task) => navigate(`/chat/task/${task.id}/user/${task.user_id}`)}
      />

      {(taskActionError || taskActionNotice) && (
        <p style={{ color: taskActionError ? "red" : "#0f766e" }}>
          {taskActionError || taskActionNotice}
        </p>
      )}
      {tasksError && <p style={{ color: "red" }}>{tasksError}</p>}

      <AccountSettings userId={userId} />
    </div>
  );
}

function OwnerTasksSection({
  title,
  color,
  tasks,
  emptyText,
  onEdit,
  onDelete,
  onCancel,
  onOpenChat,
}) {
  const t = useT();
  const labels = useLabels();
  const { date } = useDates();
  return (
    <div style={{ marginTop: "2rem" }}>
      <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <span
          style={{
            display: "inline-block",
            width: "12px",
            height: "12px",
            borderRadius: "999px",
            backgroundColor: color,
          }}
        />
        {title}
      </h3>
      {(!tasks || tasks.length === 0) && <p style={{ color: "#475569" }}>{emptyText}</p>}
      {tasks &&
        tasks.map((task) => (
          <div key={task.id} style={{ ...taskCard, borderColor: color }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div>
                <p style={{ margin: "0 0 0.2rem 0", fontWeight: 600 }}>{task.title}</p>
                <p style={{ margin: 0, color: "#475569" }}>
                  {task.category ? labels.category(task.category) : t("profile.noCategory")} ·{" "}
                  {task.created_at ? date(task.created_at) : t("profile.dateUnknown")}
                </p>
                {task.assigned_helper_id && (
                  <p style={{ margin: "0.2rem 0 0 0", color: "#64748b" }}>
                    {t("profile.helper", { name: task.helper_name || t("profile.yourHelper") })}
                  </p>
                )}
              </div>
              <span
                style={{
                  backgroundColor: color,
                  color: "#fff",
                  padding: "0.2rem 0.5rem",
                  borderRadius: "999px",
                  fontSize: "0.8rem",
                  alignSelf: "flex-start",
                  textTransform: "capitalize",
                }}
              >
                {statusLabel(t, task.status)}
              </span>
            </div>
            <div style={{ marginTop: "0.6rem", display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              {(task.status || "open") === "open" && (
                <button style={smallButton} onClick={() => onEdit(task.id)}>
                  {t("common.edit")}
                </button>
              )}
              {task.assigned_helper_id && ["in_progress", "completed"].includes(task.status) && (
                <button style={smallButton} onClick={() => onOpenChat(task)}>
                  {task.status === "completed" ? t("profile.openChatReview") : t("profile.openChatConfirm")}
                </button>
              )}
              {task.status !== "cancelled" && task.status !== "completed" && (
                <button
                  style={smallButton}
                  onClick={() => onCancel(task.id)}
                >
                  {t("common.cancel")}
                </button>
              )}
              {["open", "cancelled"].includes(task.status || "open") && (
                <button
                  style={smallDangerButton}
                  onClick={() => onDelete(task.id)}
                >
                  {t("common.delete")}
                </button>
              )}
            </div>
          </div>
        ))}
    </div>
  );
}

function TasksSection({ title, color, tasks, emptyText, onOpen }) {
  const t = useT();
  const labels = useLabels();
  const { date } = useDates();
  return (
    <div style={{ marginTop: "2rem" }}>
      <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        <span
          style={{
            display: "inline-block",
            width: "12px",
            height: "12px",
            borderRadius: "999px",
            backgroundColor: color,
          }}
        />
        {title}
      </h3>
      {(!tasks || tasks.length === 0) && <p style={{ color: "#475569" }}>{emptyText}</p>}
      {tasks &&
        tasks.map((task) => (
          <div key={task.id} style={{ ...taskCard, borderColor: color }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div>
                <p style={{ margin: "0 0 0.2rem 0", fontWeight: 600 }}>{task.title}</p>
                <p style={{ margin: 0, color: "#475569" }}>
                  {task.category ? labels.category(task.category) : t("profile.noCategory")} ·{" "}
                  {task.created_at ? date(task.created_at) : t("profile.dateUnknown")}
                </p>
              </div>
              <span
                style={{
                  backgroundColor: color,
                  color: "#fff",
                  padding: "0.2rem 0.5rem",
                  borderRadius: "999px",
                  fontSize: "0.8rem",
                  alignSelf: "flex-start",
                  textTransform: "capitalize",
                }}
              >
                {statusLabel(t, task.status)}
              </span>
            </div>
            {onOpen && (
              <div style={{ marginTop: "0.6rem" }}>
                <button style={smallButton} onClick={() => onOpen(task)}>
                  {t("profile.openChat")}
                </button>
              </div>
            )}
          </div>
        ))}
    </div>
  );
}

const TIME_SLOTS = [{ key: "mornings" }, { key: "weekday_evenings" }, { key: "weekends" }];

// availability is jsonb. Older rows may hold a JSON-encoded string, plain
// text, or HelperSetup's old "weekdays_evenings" key; normalise them all.
function parseAvailability(raw) {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      value = { note: value };
    }
  }
  if (!value || typeof value !== "object") value = {};
  return {
    general: Boolean(value.general),
    mornings: Boolean(value.mornings),
    weekday_evenings: Boolean(value.weekday_evenings ?? value.weekdays_evenings),
    weekends: Boolean(value.weekends),
    note: typeof value.note === "string" ? value.note : "",
  };
}

const inputStyle = {
  width: "100%",
  padding: "0.65rem",
  borderRadius: "8px",
  border: "1px solid #d0d7de",
  marginTop: "0.35rem",
};

const chipContainer = {
  display: "flex",
  flexWrap: "wrap",
  gap: "0.5rem",
};

const saveButton = {
  padding: "0.75rem",
  border: "none",
  borderRadius: "8px",
  backgroundColor: "#1d4ed8",
  color: "#fff",
  fontWeight: 600,
  cursor: "pointer",
};

const smallButton = {
  border: "1px solid #c7d2fe",
  background: "#eef2ff",
  color: "#3730a3",
  padding: "0.3rem 0.6rem",
  borderRadius: "999px",
  fontSize: "0.75rem",
  cursor: "pointer",
};

const smallDangerButton = {
  border: "1px solid #fecaca",
  background: "#fee2e2",
  color: "#b91c1c",
  padding: "0.3rem 0.6rem",
  borderRadius: "999px",
  fontSize: "0.75rem",
  cursor: "pointer",
};

const matchCard = {
  border: "1px solid #bfdbfe",
  borderRadius: "12px",
  padding: "1rem",
  backgroundColor: "#f8fbff",
  display: "flex",
  flexDirection: "column",
  gap: "0.9rem",
};

const summaryCard = {
  border: "1px solid #e2e8f0",
  borderRadius: "10px",
  padding: "0.9rem",
  backgroundColor: "#f8fafc",
};

const taskCard = {
  border: "1px solid #e2e8f0",
  borderRadius: "10px",
  padding: "0.75rem",
  marginTop: "0.6rem",
  backgroundColor: "#fff",
};
