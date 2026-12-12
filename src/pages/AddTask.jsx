import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Geolocation } from "@capacitor/geolocation";
import { supabase } from "../lib/supabaseClient";
import { categoryOptions, toolsOptions } from "../lib/constants";
import { useAuth } from "../auth/useAuth";
import { postApi } from "../lib/apiBase";

const formatSuggestedPrice = (min, max, currency) => {
  const cur = currency || "EUR";
  if (min && max) return `${min}–${max} ${cur}`;
  if (min) return `From ${min} ${cur}`;
  if (max) return `Up to ${max} ${cur}`;
  return "";
};

// Used for both creating a task (/add-task) and editing one (/task/:id/edit).
export default function AddTask() {
  const navigate = useNavigate();
  const { id: editId } = useParams();
  const isEdit = Boolean(editId);
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && !user) {
      navigate("/login", { replace: true });
    }
  }, [user, authLoading, navigate]);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [toolsNeeded, setToolsNeeded] = useState([]);

  const [priceMin, setPriceMin] = useState("");
  const [priceMax, setPriceMax] = useState("");
  const [currency, setCurrency] = useState("EUR");

  const [distanceValue, setDistanceValue] = useState("");
  const [distanceUnit, setDistanceUnit] = useState("km");

  const [locationLat, setLocationLat] = useState("");
  const [locationLng, setLocationLng] = useState("");
  const [locationLabel, setLocationLabel] = useState(""); // saved to location_text
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [showManualCoords, setShowManualCoords] = useState(false);

  const [loading, setLoading] = useState(false);
  const [loadingTask, setLoadingTask] = useState(isEdit);
  const [loadError, setLoadError] = useState("");

  // Edit mode: load the task and fill in the form. Only the owner's open
  // tasks can be edited.
  useEffect(() => {
    if (!isEdit || !user?.id) return;
    let cancelled = false;

    (async () => {
      setLoadingTask(true);
      setLoadError("");

      const { data, error } = await supabase
        .from("tasks")
        .select(
          "id, user_id, status, title, description, category, tools_needed, price_min, price_max, currency, max_distance_km, location_text, location_lat, location_lng"
        )
        .eq("id", editId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (cancelled) return;

      if (error || !data) {
        setLoadError(error?.message || "Task not found, or it isn't yours.");
      } else if ((data.status || "open") !== "open") {
        setLoadError("Only open tasks can be edited.");
      } else {
        setTitle(data.title || "");
        setDescription(data.description || "");
        setCategory(data.category || "");
        setToolsNeeded(data.tools_needed || []);
        setPriceMin(data.price_min != null ? String(data.price_min) : "");
        setPriceMax(data.price_max != null ? String(data.price_max) : "");
        setCurrency(data.currency || "EUR");
        setDistanceValue(data.max_distance_km != null ? String(data.max_distance_km) : "");
        setDistanceUnit("km");
        setLocationLabel(data.location_text || "");
        setLocationLat(data.location_lat != null ? String(data.location_lat) : "");
        setLocationLng(data.location_lng != null ? String(data.location_lng) : "");
      }
      setLoadingTask(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [isEdit, editId, user?.id]);

  const handleAiDescription = async () => {
    if (!title && !category) {
      setDescription(
        "This task requires general assistance. More details can be discussed with the helper."
      );
      return;
    }

    try {
      const response = await postApi("/api/generateDescription", { title, category });

      const data = await response.json();

      if (data.description) {
        setDescription(data.description);
        return;
      }

      setDescription(
        `I need help with: ${title || "this task"}. We can discuss specifics such as what needs to be done, timing, and compensation.`
      );
    } catch (err) {
      console.error("AI description error", err);
      setDescription(
        `I'm looking for someone to help with ${title || "this task"}${
          category ? ` (${category})` : ""
        }. We can discuss details such as timing, tools, and compensation.`
      );
    }
  };

  const handleAiPrice = async () => {
    if (!category && !title) {
      setPriceMin("30");
      setPriceMax("50");
      setCurrency("EUR");
      return;
    }

    try {
      const response = await postApi("/api/suggestPrice", {
        title,
        category,
        city: locationLabel || "Milan",
      });

      const data = await response.json();

      if (data.price_min || data.price_max) {
        if (data.price_min) setPriceMin(String(data.price_min));
        if (data.price_max) setPriceMax(String(data.price_max));
        if (data.currency) setCurrency(data.currency);
        return;
      }

      setPriceMin("30");
      setPriceMax("50");
      setCurrency("EUR");
    } catch (err) {
      console.error("AI price error", err);

      let min = "30";
      let max = "50";
      if (category === "Cleaning") {
        min = "15";
        max = "25";
      } else if (category === "Gardening") {
        min = "25";
        max = "45";
      } else if (category === "Moving") {
        min = "40";
        max = "80";
      } else if (category === "Tutoring") {
        min = "20";
        max = "35";
      } else if (category === "Handyman") {
        min = "50";
        max = "100";
      }

      setPriceMin(min);
      setPriceMax(max);
      setCurrency("EUR");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    if (!user) {
      alert("You must be logged in to create a task.");
      setLoading(false);
      return;
    }

    const priceMinNumber = priceMin !== "" ? Number(priceMin) : null;
    const priceMaxNumber = priceMax !== "" ? Number(priceMax) : null;

    const distanceNumber = distanceValue !== "" ? Number(distanceValue) : null;
    const maxDistanceNumber =
      distanceNumber != null && !Number.isNaN(distanceNumber)
        ? Math.max(0, distanceUnit === "m" ? distanceNumber / 1000 : distanceNumber)
        : null;

    const locationLatNumber = locationLat !== "" ? Number(locationLat) : null;
    const locationLngNumber = locationLng !== "" ? Number(locationLng) : null;

    const fields = {
      title,
      description,
      category,
      tools_needed: toolsNeeded,

      price_min: priceMinNumber,
      price_max: priceMaxNumber,
      currency: currency || "EUR",

      max_distance_km: maxDistanceNumber,

      location_text: locationLabel || null,
      location_lat: locationLatNumber,
      location_lng: locationLngNumber,
    };

    if (isEdit) {
      const { error } = await supabase
        .from("tasks")
        .update(fields)
        .eq("id", editId)
        .eq("user_id", user.id);

      setLoading(false);

      if (error) {
        alert("Error saving task: " + error.message);
        return;
      }

      navigate(`/task/${editId}`);
      return;
    }

    const task = {
      ...fields,
      user_id: user.id,
      barter: false,
      is_negotiable: false,
      status: "open",
    };

    const { error } = await supabase.from("tasks").insert([task]);

    setLoading(false);

    if (error) {
      alert("Error creating task: " + error.message);
      return;
    }

    alert("Task created!");

    // Reset once
    setTitle("");
    setDescription("");
    setCategory("");
    setToolsNeeded([]);
    setPriceMin("");
    setPriceMax("");
    setCurrency("EUR");
    setDistanceValue("");
    setDistanceUnit("km");
    setLocationLat("");
    setLocationLng("");
    setLocationLabel("");
    setLocationError("");
    setShowManualCoords(false);

    navigate("/tasks");
  };

  const toggleTool = (tool) => {
    setToolsNeeded((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
    );
  };

  if (isEdit && (loadingTask || loadError)) {
    return (
      <div style={containerStyle}>
        {loadError ? <p style={{ color: "#b91c1c" }}>{loadError}</p> : <p>Loading task…</p>}
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <h2 style={{ textAlign: "center", marginBottom: "1rem" }}>
        {isEdit ? "Edit Task" : "Add a New Task"}
      </h2>

      <form onSubmit={handleSubmit} style={formStyle}>
        <input
          type="text"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          style={inputStyle}
        />

        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          <textarea
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            style={inputStyle}
          />
          <button type="button" onClick={handleAiDescription} style={aiButtonStyle}>
            ✨ Suggest Description
          </button>
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          required
          style={inputStyle}
        >
          <option value="">-- Select Category --</option>
          {categoryOptions.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <div>
          <label>Tools (click to select):</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.5rem" }}>
            {toolsOptions.map((tool) => (
              <div
                key={tool}
                onClick={() => toggleTool(tool)}
                style={{
                  padding: "0.5rem 1rem",
                  borderRadius: "20px",
                  border: toolsNeeded.includes(tool) ? "1px solid #007BFF" : "1px solid #ccc",
                  background: toolsNeeded.includes(tool) ? "#007BFF" : "#f9f9f9",
                  color: toolsNeeded.includes(tool) ? "#fff" : "#000",
                  cursor: "pointer",
                }}
              >
                {tool}
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <input
            type="number"
            min="0"
            step="0.5"
            placeholder="Min price"
            value={priceMin}
            onChange={(e) => setPriceMin(e.target.value)}
            style={{ ...inputStyle, flex: 1 }}
          />
          <input
            type="number"
            min="0"
            step="0.5"
            placeholder="Max price"
            value={priceMax}
            onChange={(e) => setPriceMax(e.target.value)}
            style={{ ...inputStyle, flex: 1 }}
          />
          <input
            type="text"
            placeholder="Currency"
            value={currency}
            readOnly
            style={{ ...inputStyle, width: "120px", backgroundColor: "#f8fafc" }}
          />
        </div>

        <button type="button" onClick={handleAiPrice} style={aiButtonStyle}>
          ✨ Suggest Price
        </button>

        {formatSuggestedPrice(priceMin, priceMax, currency) && (
          <p style={{ margin: 0, color: "#555" }}>
            Suggested: {formatSuggestedPrice(priceMin, priceMax, currency)}
          </p>
        )}

        {/* LOCATION */}
        <div style={sectionStyle}>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={async () => {
                setLocating(true);
                setLocationError("");
                try {
                  const pos = await Geolocation.getCurrentPosition();
                  const { latitude, longitude } = pos.coords;
                  setLocationLat(latitude.toFixed(6));
                  setLocationLng(longitude.toFixed(6));
                  setShowManualCoords(false);
                } catch (err) {
                  setLocationError(err?.message || "Could not get location.");
                } finally {
                  setLocating(false);
                }
              }}
              style={primaryGhostButton}
              disabled={locating}
            >
              {locating ? "Getting location…" : "Use my current location"}
            </button>

            <button
              type="button"
              onClick={() => setShowManualCoords((prev) => !prev)}
              style={secondaryGhostButton}
            >
              {showManualCoords ? "Hide manual coordinates" : "Enter coords manually"}
            </button>
          </div>

          {locationError && <p style={{ color: "#b91c1c", margin: "0.25rem 0 0 0" }}>{locationError}</p>}

          {locationLat && locationLng && (
            <p style={{ margin: "0.35rem 0 0 0", color: "#0f172a" }}>
              Using coordinates: {locationLat}, {locationLng}
            </p>
          )}

          <label style={{ marginTop: "0.5rem", display: "block" }}>
            Location (city/area, optional):
            <input
              type="text"
              placeholder="e.g. Milan city center"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              style={{ ...inputStyle, marginTop: "0.35rem" }}
            />
          </label>

          {showManualCoords && (
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
              <input
                type="number"
                step="0.000001"
                placeholder="Latitude"
                value={locationLat}
                onChange={(e) => setLocationLat(e.target.value)}
                style={{ ...inputStyle, flex: 1 }}
              />
              <input
                type="number"
                step="0.000001"
                placeholder="Longitude"
                value={locationLng}
                onChange={(e) => setLocationLng(e.target.value)}
                style={{ ...inputStyle, flex: 1 }}
              />
            </div>
          )}
        </div>

        {/* DISTANCE */}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <input
            type="number"
            min="0"
            step="0.1"
            placeholder="Search radius"
            value={distanceValue}
            onChange={(e) => setDistanceValue(e.target.value)}
            style={{ ...inputStyle, flex: 1 }}
          />
          <select
            value={distanceUnit}
            onChange={(e) => setDistanceUnit(e.target.value)}
            style={{ ...inputStyle, width: "140px" }}
          >
            <option value="km">Kilometers</option>
            <option value="m">Meters</option>
          </select>
        </div>

        <p style={{ margin: "0", color: "#555", fontSize: "0.9rem" }}>
          We store this in km; meters will be converted.
        </p>

        <button type="submit" disabled={loading} style={buttonStyle}>
          {loading ? (isEdit ? "Saving..." : "Creating...") : isEdit ? "Save Changes" : "Create Task"}
        </button>
      </form>
    </div>
  );
}

const containerStyle = { maxWidth: "600px", margin: "2rem auto", padding: "1rem" };
const formStyle = { display: "flex", flexDirection: "column", gap: "0.75rem" };
const inputStyle = { width: "100%", padding: "0.75rem", borderRadius: "8px", border: "1px solid #ddd", fontSize: "1rem" };
const buttonStyle = { padding: "0.75rem", background: "#007BFF", color: "white", border: "none", borderRadius: "8px", cursor: "pointer" };

const aiButtonStyle = {
  alignSelf: "flex-start",
  padding: "0.5rem 0.75rem",
  background: "#e2e8f0",
  color: "#0f172a",
  border: "1px solid #94a3b8",
  borderRadius: "8px",
  cursor: "pointer",
  fontSize: "0.95rem",
  fontWeight: 600,
};

const sectionStyle = {
  border: "1px solid #e2e8f0",
  borderRadius: "10px",
  padding: "0.75rem",
  backgroundColor: "#f8fafc",
  display: "flex",
  flexDirection: "column",
  gap: "0.35rem",
};

const primaryGhostButton = {
  padding: "0.6rem 0.9rem",
  borderRadius: "8px",
  border: "1px solid #1d4ed8",
  backgroundColor: "white",
  color: "#1d4ed8",
  cursor: "pointer",
  fontWeight: 600,
};

const secondaryGhostButton = {
  padding: "0.6rem 0.9rem",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  backgroundColor: "white",
  color: "#0f172a",
  cursor: "pointer",
  fontWeight: 500,
};
