// Languages: English and Italian.
//
// useT() gives t("some.key", { name: "Anna" }) → the text in the chosen
// language, with {name} filled in. Missing Italian text falls back to English.
// The choice is remembered on this device; the first visit follows the
// phone/browser language.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import en from "./en";
import it from "./it";

export const LANGUAGES = [
  { code: "en", label: "EN", name: "English" },
  { code: "it", label: "IT", name: "Italiano" },
];

const DICTS = { en, it };
const STORAGE_KEY = "jagodoo.lang";

function initialLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && DICTS[saved]) return saved;
  } catch {
    /* private mode */
  }
  const nav = (navigator.languages?.[0] || navigator.language || "en").toLowerCase();
  return nav.startsWith("it") ? "it" : "en";
}

// The current language for code outside React (e.g. the AI request).
let current = initialLang();
export const currentLang = () => current;

export function translate(lang, key, vars) {
  let text = DICTS[lang]?.[key] ?? DICTS.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v ?? ""));
  }
  return text;
}

const LangContext = createContext({ lang: "en", setLang: () => {}, t: (k) => k });

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(current);

  const setLang = useCallback((code) => {
    if (!DICTS[code]) return;
    current = code;
    try {
      localStorage.setItem(STORAGE_KEY, code);
    } catch {
      /* private mode */
    }
    setLangState(code);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo(
    () => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang, setLang]
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useT() {
  return useContext(LangContext).t;
}

export function useLang() {
  return useContext(LangContext);
}

// Categories and tools are saved in English in the database; only the label
// shown on screen is translated.
export function useLabels() {
  const { lang } = useLang();
  const label = (prefix, value) => {
    if (!value) return value;
    const key = `${prefix}.${value}`;
    const text = translate(lang, key);
    return text === key ? value : text;
  };
  return {
    category: (v) => label("cat", v),
    tool: (v) => label("tool", v),
  };
}

// Dates in the chosen language.
export function useDates() {
  const { lang } = useLang();
  const locale = lang === "it" ? "it-IT" : "en-GB";
  return {
    date: (d, opts) => (d ? new Date(d).toLocaleDateString(locale, opts) : ""),
    dateTime: (d) => (d ? new Date(d).toLocaleString(locale) : ""),
    time: (d) =>
      d ? new Date(d).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "",
  };
}

// Login-service errors come in English; show the known ones in the chosen language.
export function authErrorKey(message = "") {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "authErr.invalid";
  if (m.includes("not confirmed")) return "authErr.notConfirmed";
  if (m.includes("already registered") || m.includes("already been registered")) return "authErr.exists";
  if (m.includes("at least 6")) return "authErr.weak";
  if (m.includes("rate limit") || m.includes("too many")) return "authErr.rate";
  return null;
}

// Automatic chat notes are saved in English by the database. Show them in
// the chosen language by recognising the English text.
const NOTE_KEYS = [
  "note.accepted",
  "note.ownerReleased",
  "note.helperReleased",
  "note.completed",
  "note.ownerConfirmed",
  "note.helperConfirmed",
  "note.cancelled",
];
const NOTE_BY_TEXT = new Map(NOTE_KEYS.map((k) => [en[k], k]));

export function noteText(lang, text) {
  const key = text && NOTE_BY_TEXT.get(text);
  return key ? translate(lang, key) : text;
}
