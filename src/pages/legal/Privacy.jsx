import { useLang } from "../../i18n";
import PrivacyEn from "./PrivacyEn";
import PrivacyIt from "./PrivacyIt";

export default function Privacy() {
  const { lang } = useLang();
  return lang === "it" ? <PrivacyIt /> : <PrivacyEn />;
}
