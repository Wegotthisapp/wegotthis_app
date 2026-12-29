// Where the "confirm your email" link lands. Supabase reads the login from
// the link automatically; this page just says what happened next.
// (Signing up happens only on /signup, where people accept the terms.)

import { Link } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { useT } from "../i18n";

export default function Auth() {
  const { user, loading } = useAuth();
  const t = useT();

  return (
    <div style={{ maxWidth: 420, margin: "3rem auto", padding: "0 1rem", textAlign: "center" }}>
      {loading ? (
        <p>{t("common.pleaseWait")}</p>
      ) : user ? (
        <>
          <h2>{t("auth.confirmedTitle")}</h2>
          <p>{t("auth.confirmedText")}</p>
          <p>
            <Link to="/verify-phone" state={{ from: "/profile" }}>
              <strong>{t("auth.nextPhone")}</strong>
            </Link>
          </p>
          <Link to="/profile">{t("auth.goProfile")}</Link>
        </>
      ) : (
        <>
          <h2>{t("auth.almostTitle")}</h2>
          <p>{t("auth.almostText")}</p>
          <p>
            <Link to="/login">{t("login.title")}</Link> · <Link to="/signup">{t("signup.title")}</Link>
          </p>
        </>
      )}
    </div>
  );
}
