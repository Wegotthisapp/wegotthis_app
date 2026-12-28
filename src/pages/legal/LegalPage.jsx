import { Link } from "react-router-dom";
import { LEGAL } from "../../config/brand";

export function fill(value) {
  return value || "[to be added]";
}

export function ContactLine() {
  return LEGAL.email ? <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a> : <span>{fill("")}</span>;
}

export default function LegalPage({ title, children }) {
  return (
    <div className="legal-page">
      <h1>{title}</h1>
      <p className="legal-updated">Last updated: {LEGAL.updated}</p>
      {children}
      <p style={{ marginTop: "2rem" }}>
        <Link to="/privacy">Privacy policy</Link> · <Link to="/terms">Terms of use</Link>
      </p>
    </div>
  );
}
