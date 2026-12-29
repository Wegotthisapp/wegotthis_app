// Shown instead of a form when the person hasn't verified their phone yet.

import { useLocation, useNavigate } from "react-router-dom";
import { useT } from "../i18n";

export default function PhoneGate({ textKey }) {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <div
      style={{
        marginTop: 12,
        padding: 16,
        borderRadius: 14,
        border: "2px solid #fde68a",
        background: "#fffbeb",
        color: "#78350f",
      }}
    >
      <strong>{t("phone.gateTitle")}</strong>
      <p style={{ margin: "6px 0 10px 0" }}>{t(textKey)}</p>
      <button
        type="button"
        onClick={() => navigate("/verify-phone", { state: { from: location.pathname } })}
        style={{ background: "#d97706", borderRadius: 999, fontWeight: 700 }}
      >
        {t("phone.gateButton")}
      </button>
    </div>
  );
}
