import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabaseClient";

export default function Login() {
  const nav = useNavigate();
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
    if (error) { setErr(error.message); setLoading(false); return; }

    // On success, return to the page that required login (or the profile).
    if (data.session?.user) nav(location.state?.from || "/profile", { replace: true });
    setLoading(false);
  };

  return (
    <div className="auth-container">
      <h2>Log in</h2>
      <form onSubmit={onSubmit}>
        <input
          type="email" placeholder="Email"
          value={email} onChange={(e)=>setEmail(e.target.value)} required
        />
        <input
          type="password" placeholder="Password"
          value={password} onChange={(e)=>setPassword(e.target.value)} required
        />
        <button disabled={loading} type="submit">
          {loading ? "Logging in..." : "Log in"}
        </button>
      </form>
      {err && <p style={{color:"red"}}>{err}</p>}
    </div>
  );
}
