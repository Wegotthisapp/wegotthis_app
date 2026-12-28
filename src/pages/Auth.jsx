// Where the "confirm your email" link lands. Supabase reads the login from
// the link automatically; this page just says what happened next.
// (Signing up happens only on /signup, where people accept the terms.)

import { Link } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export default function Auth() {
  const { user, loading } = useAuth();

  return (
    <div style={{ maxWidth: 420, margin: "3rem auto", padding: "0 1rem", textAlign: "center" }}>
      {loading ? (
        <p>One moment…</p>
      ) : user ? (
        <>
          <h2>Your email is confirmed</h2>
          <p>Welcome to Jagodoo! Set up your profile so people know who you are.</p>
          <Link to="/profile">Go to my profile</Link>
        </>
      ) : (
        <>
          <h2>Almost there</h2>
          <p>If you've just confirmed your email, log in to continue.</p>
          <p>
            <Link to="/login">Log in</Link> · <Link to="/signup">Create an account</Link>
          </p>
        </>
      )}
    </div>
  );
}
