import { Link } from "react-router-dom";
import { BRAND, LEGAL } from "../config/brand";

export default function Footer() {
  return (
    <footer className="site-footer">
      <Link to="/privacy">Privacy</Link>
      <Link to="/terms">Terms</Link>
      {LEGAL.email && <a href={`mailto:${LEGAL.email}`}>Contact</a>}
      <div style={{ marginTop: "0.5rem" }}>
        © {new Date().getFullYear()} {BRAND.name}
      </div>
    </footer>
  );
}
