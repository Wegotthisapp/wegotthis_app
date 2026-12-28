import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";

export default function Signup() {
  const nav = useNavigate();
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
    if (!name) { setErr("Please enter your name."); return; }
    if (!agreed) {
      setErr("Please confirm you're 18 or older and agree to the Terms and Privacy policy.");
      return;
    }
    if (name.includes("@")) {
      setErr("Please use your name, not your email address. Other people will see it.");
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
      setErr(error.message);
      setLoading(false);
      return;
    }

    if (data.session?.user) {
      // Email confirmation is off: save the name now as well, just in case.
      await supabase.rpc("save_my_profile", { p: { full_name: name } });
      nav("/profile");
    } else {
      setMsg("Check your email to confirm your account.");
    }
    setLoading(false);
  };

  return (
    <div className="auth-container">
      <h2>Create account</h2>
      <form onSubmit={onSubmit}>
        <input
          type="text" placeholder="Full name"
          value={fullName} onChange={(e)=>setFullName(e.target.value)} required
        />
        <input
          type="email" placeholder="Email"
          value={email} onChange={(e)=>setEmail(e.target.value)} required
        />
        <input
          type="password" placeholder="Password"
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
            I'm 18 or older and I agree to the <Link to="/terms" target="_blank">Terms of use</Link>{" "}
            and the <Link to="/privacy" target="_blank">Privacy policy</Link>.
          </span>
        </label>
        <button disabled={loading} type="submit">
          {loading ? "Signing up..." : "Sign up"}
        </button>
      </form>
      {err && <p style={{color:"red"}}>{err}</p>}
      {msg && <p>{msg}</p>}
    </div>
  );
}
