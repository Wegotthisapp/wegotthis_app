import { useLang } from "../../i18n";
import TermsEn from "./TermsEn";
import TermsIt from "./TermsIt";

export default function Terms() {
  const { lang } = useLang();
  return lang === "it" ? <TermsIt /> : <TermsEn />;
}
