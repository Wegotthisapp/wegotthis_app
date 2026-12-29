import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { loadReviewsFor } from "../lib/taskFlow";
import { Stars } from "../components/TaskFlowPanel";
import SafetyActions from "../components/SafetyActions";
import { useT, useLabels, useDates } from "../i18n";
import { loadVerifiedIds } from "../lib/phone";

export default function PublicProfile() {
  const { userId } = useParams(); // MUST match the route
  const t = useT();
  const labels = useLabels();
  const { date } = useDates();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profile, setProfile] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [phoneOk, setPhoneOk] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      if (!userId) return;

      setLoading(true);
      setError("");

      const { data, error } = await supabase
        .from("public_profiles")
        .select(
          `
          id,
          full_name,
          avatar_url,
          bio,
          helper_categories,
          helper_tools
        `
        )
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        setError(error.message);
        setProfile(null);
      } else if (!data) {
        setError(t("public.notFound"));
        setProfile(null);
      } else {
        setProfile(data);
      }

      setLoading(false);
    }

    loadProfile();
    if (userId) {
      loadReviewsFor(userId).then(setReviews);
      loadVerifiedIds([userId]).then((ids) => setPhoneOk(ids.has(userId)));
    }
  }, [userId]);

  if (loading) return <div style={{ padding: 20 }}>{t("profile.loading")}</div>;

  if (error) {
    return (
      <div style={{ padding: 20 }}>
        <h2>{t("public.title")}</h2>
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div style={{ padding: 20, maxWidth: 800, margin: "0 auto" }}>
      <h2>{profile.full_name || t("common.user")}</h2>
      {phoneOk && (
        <p style={{ marginTop: -8, color: "#15803d", fontWeight: 600 }}>✓ {t("phone.badge")}</p>
      )}
      <div style={{ marginBottom: 12 }}>
        <SafetyActions userId={profile.id} userName={profile.full_name} />
      </div>

      {profile.avatar_url && (
        <img
          src={profile.avatar_url}
          alt="Avatar"
          style={{
            width: 96,
            height: 96,
            borderRadius: "50%",
            objectFit: "cover",
            marginBottom: 12,
          }}
        />
      )}

      {profile.bio && <p>{profile.bio}</p>}

      <div style={{ marginTop: 12 }}>
        <strong>{t("public.canHelp")}</strong>{" "}
        {profile.helper_categories?.length
          ? profile.helper_categories.map(labels.category).join(", ")
          : "—"}
      </div>

      <div style={{ marginTop: 12 }}>
        <strong>{t("public.tools")}</strong>{" "}
        {profile.helper_tools?.length ? profile.helper_tools.map(labels.tool).join(", ") : "—"}
      </div>

      <h3 style={{ marginTop: 28 }}>{t("public.reviews")}</h3>
      {reviews.length === 0 ? (
        <p style={{ color: "#64748b" }}>{t("public.noReviews")}</p>
      ) : (
        <>
          <p style={{ marginTop: 0 }}>
            <Stars value={reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length} />{" "}
            {t(reviews.length === 1 ? "public.fromOne" : "public.from", {
              avg: (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1),
              n: reviews.length,
            })}
          </p>
          {reviews.map((r) => (
            <div
              key={r.id}
              style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 12, marginBottom: 10 }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong>{r.reviewer_name || t("common.someone")}</strong>
                <Stars value={r.rating} />
              </div>
              {r.comment && <p style={{ margin: "6px 0 0 0", whiteSpace: "pre-wrap" }}>{r.comment}</p>}
              <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 6 }}>
                {date(r.created_at)}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
