// /verify-phone: send an SMS code to a mobile number, then type it in.

import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useT } from "../i18n";
import { confirmPhoneCode, normalizePhone, sendPhoneCode, usePhoneVerified } from "../lib/phone";

// Supabase's messages are in English; turn the common ones into our texts.
function errorKey(error) {
  const m = `${error?.code || ""} ${error?.message || ""}`.toLowerCase();
  if (m.includes("already") && (m.includes("registered") || m.includes("exists"))) return "phone.taken";
  if (m.includes("expired") || m.includes("invalid") || m.includes("otp")) return "phone.badCode";
  if (m.includes("rate") || m.includes("security purposes") || m.includes("too many")) return "phone.tooMany";
  if (m.includes("provider") || m.includes("disabled") || m.includes("sms") || m.includes("twilio"))
    return "phone.notReady";
  return null;
}

export default function VerifyPhone() {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const verified = usePhoneVerified();
  const backTo = location.state?.from || "/profile";

  const [number, setNumber] = useState("+39 ");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const showError = (e) => {
    const k = errorKey(e);
    setError(k ? t(k) : e?.message || t("common.error"));
  };

  async function send(e) {
    e?.preventDefault();
    const phone = normalizePhone(number);
    if (!phone) return setError(t("phone.badNumber"));
    setBusy("send");
    setError("");
    try {
      await sendPhoneCode(phone);
      setSentTo(phone);
      setCode("");
    } catch (err) {
      showError(err);
    } finally {
      setBusy("");
    }
  }

  async function verify(e) {
    e.preventDefault();
    const token = code.replace(/\D/g, "");
    if (token.length < 4) return setError(t("phone.badCode"));
    setBusy("verify");
    setError("");
    try {
      await confirmPhoneCode(sentTo, token);
      setDone(true);
    } catch (err) {
      const k = errorKey(err);
      setError(k === "phone.taken" ? t(k) : t("phone.badCode"));
    } finally {
      setBusy("");
    }
  }

  if (done || verified === true) {
    return (
      <div className="auth-container">
        <h2>{t("phone.done")}</h2>
        <button type="button" onClick={() => navigate(backTo, { replace: true })}>
          {t("phone.continue")}
        </button>
      </div>
    );
  }

  return (
    <div className="auth-container">
      <h2>{t("phone.title")}</h2>
      <p style={{ color: "#475569", lineHeight: 1.5 }}>{t("phone.why")}</p>

      {!sentTo ? (
        <form onSubmit={send}>
          <label style={{ display: "block", textAlign: "left", fontWeight: 600 }}>
            {t("phone.number")}
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t("phone.placeholder")}
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              required
            />
          </label>
          <button type="submit" disabled={!!busy}>
            {busy === "send" ? t("phone.sending") : t("phone.send")}
          </button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <p>{t("phone.sent", { phone: sentTo })}</p>
          <label style={{ display: "block", textAlign: "left", fontWeight: 600 }}>
            {t("phone.code")}
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              style={{ letterSpacing: "0.3em", fontSize: "1.2rem" }}
            />
          </label>
          <button type="submit" disabled={!!busy}>
            {busy === "verify" ? t("phone.verifying") : t("phone.verify")}
          </button>
          <p style={{ marginTop: 12, display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" style={linkBtn} onClick={send} disabled={!!busy}>
              {t("phone.resend")}
            </button>
            <button
              type="button"
              style={linkBtn}
              onClick={() => {
                setSentTo("");
                setError("");
              }}
            >
              {t("phone.change")}
            </button>
          </p>
        </form>
      )}

      {error && <p style={{ color: "#b91c1c" }}>{error}</p>}
    </div>
  );
}

const linkBtn = {
  background: "none",
  color: "#2563eb",
  padding: 0,
  textDecoration: "underline",
  fontSize: "0.9rem",
};
