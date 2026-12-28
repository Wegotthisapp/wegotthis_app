import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";
import { useT, authErrorKey } from "../i18n";

export default function Signup() {
  const nav = useNavigate();
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr(""); setMsg("");

    // The name is shown publicly, so it must not be an email address.
    const name = fullName.trim();
    if (!name) { setErr(t("signup.needName")); return; }
    if (!agreed) {
      setErr(t("signup.needAgree"));
      return;
    }
    if (name.includes("@")) {
      setErr(t("signup.notEmail"));
      return;
    }
    setLoading(true);

    // Inside the native app there is no meaningful window.location.origin
    // (it resolves to an internal webview URL), so the confirmation email
    // must point at the deployed web app instead. VITE_SITE_URL is unset
    // in the web build, so behavior there is unchanged.
    const siteUrl = import.meta.env.VITE_SITE_URL || window.location.origin;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      // The name travels with the account. A database trigger copies it into
      // the profile when the account is created, so it is saved even though
      // the person has no session until they confirm their email.
      options: { emailRedirectTo: siteUrl + "/auth", data: { full_name: name } }
    });
    if (error) {
      const k = authErrorKey(error.message);
      setErr(k ? t(k) : error.message);
      setLoading(false);
      return;
    }

    if (data.session?.user) {
      // Email confirmation is off: save the name now as well, just in case.
      await supabase.rpc("save_my_profile", { p: { full_name: name } });
      nav("/profile");
    } else {
      setMsg(t("signup.checkEmail"));
    }
    setLoading(false);
  };

  return (
    <div className="auth-container">
      <h2>{t("signup.title")}</h2>
      <form onSubmit={onSubmit}>
        <input
          type="text" placeholder={t("signup.name")}
          value={fullName} onChange={(e)=>setFullName(e.target.value)} required
        />
        <input
          type="email" placeholder={t("login.email")}
          value={email} onChange={(e)=>setEmail(e.target.value)} required
        />
        <input
          type="password" placeholder={t("login.password")}
          value={password} onChange={(e)=>setPassword(e.target.value)} required
        />
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start", textAlign: "left", fontSize: 14, margin: "8px 0" }}>
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            style={{ width: "auto", marginTop: 3 }}
          />
          <span>
            {t("signup.agreeBefore")} <Link to="/terms" target="_blank">{t("signup.terms")}</Link>{" "}
            {t("signup.and")} <Link to="/privacy" target="_blank">{t("signup.privacy")}</Link>.
          </span>
        </label>
        <button disabled={loading} type="submit">
          {loading ? t("signup.busy") : t("signup.submit")}
        </button>
      </form>
      {err && <p style={{color:"red"}}>{err}</p>}
      {msg && <p>{msg}</p>}
      <p style={{ marginTop: 16 }}>
        {t("signup.haveAccount")} <Link to="/login">{t("login.title")}</Link>
      </p>
    </div>
  );
}
