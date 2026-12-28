import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { useT } from "../i18n";

// Wrap routes that need a logged-in user; others are sent to /login.
export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const t = useT();

  if (loading) return <p style={{ padding: 16 }}>{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return children;
}
