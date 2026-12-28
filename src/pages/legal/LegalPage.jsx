import { Link } from "react-router-dom";
import { LEGAL } from "../../config/brand";
import { currentLang, translate, useDates, useT } from "../../i18n";

export function fill(value) {
  return value || translate(currentLang(), "legal.toAdd");
}

export function ContactLine() {
  return LEGAL.email ? <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> : <span>{fill("")}</span>;
}

export default function LegalPage({ title, children }) {
  const t = useT();
  const { date } = useDates();
  return (
    <div className="legal-page">
      <h1>{title}</h1>
      <p className="legal-updated">
        {t("legal.updated", { date: date(LEGAL.updated, { day: "numeric", month: "long", year: "numeric" }) })}
      </p>
      {children}
      <p style={{ marginTop: "2rem" }}>
        <Link to="/privacy">{t("legal.privacy")}</Link> · <Link to="/terms">{t("legal.terms")}</Link>
      </p>
    </div>
  );
}
