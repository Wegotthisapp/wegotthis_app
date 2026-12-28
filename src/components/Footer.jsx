import { Link } from "react-router-dom";
import { BRAND, LEGAL } from "../config/brand";
import { useT } from "../i18n";

export default function Footer() {
  const t = useT();
  return (
    <footer className="site-footer">
      <Link to="/privacy">{t("footer.privacy")}</Link>
      <Link to="/terms">{t("footer.terms")}</Link>
      {LEGAL.email && <a href={`mailto:${LEGAL.email}`}>{t("footer.contact")}</a>}
      <div style={{ marginTop: "0.5rem" }}>
        © {new Date().getFullYear()} {BRAND.name}
      </div>
    </footer>
  );
}
