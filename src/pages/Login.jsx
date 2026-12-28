import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useT, authErrorKey } from "../i18n";
import { supabase } from "../lib/supabaseClient";

export default function Login() {
  const nav = useNavigate();
  const t = useT();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email, password
    });
    if (error) { const k = authErrorKey(error.message); setErr(k ? t(k) : error.message); setLoading(false); return; }

    // On success, return to the page that required login (or the profile).
    if (data.session?.user) nav(location.state?.from || "/profile", { replace: true });
    setLoading(false);
  };

  return (
    <div className="auth-container">
      <h2>{t("login.title")}</h2>
      <form onSubmit={onSubmit}>
        <input
          type="email" placeholder={t("login.email")}
          value={email} onChange={(e)=>setEmail(e.target.value)} required
        />
        <input
          type="password" placeholder={t("login.password")}
          value={password} onChange={(e)=>setPassword(e.target.value)} required
        />
        <button disabled={loading} type="submit">
          {loading ? t("login.busy") : t("login.submit")}
        </button>
      </form>
      {err && <p style={{color:"red"}}>{err}</p>}
      <p style={{ marginTop: 16 }}>
        {t("login.noAccount")} <Link to="/signup">{t("login.createAccount")}</Link>
      </p>
    </div>
  );
}
