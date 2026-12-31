import { createContext, use, useEffect, useMemo } from "react";
import { LANGS, tell, type Lang, type Line, type Sentence, type Values } from "./words.ts";

export const Language = createContext<Lang>("en");

const known = (l?: string | null) => LANGS.find(([code]) => code === l?.slice(0, 2))?.[0];
/** What somebody chose on this device before, or else the language of the device. */
export function loadLang(): Lang {
  let saved: string | null = null;
  try { saved = JSON.parse(localStorage.getItem("baton:lang") ?? "null"); } catch { /* Somebody blocked the storage. */ }
  return known(saved) ?? known(navigator.languages.find((l) => known(l))) ?? "en";
}
export function saveLang(lang: Lang) {
  try { localStorage.setItem("baton:lang", JSON.stringify(lang)); } catch { /* Then it lasts as long as this page. */ }
}

export function useWords() {
  const lang = use(Language);
  return useMemo(() => ({
    lang,
    /** Says a sentence in the language of this phone. */
    t: (s: Sentence, values?: Values) => tell(lang, values ? [s, values] : s),
    line: (l: Line) => tell(lang, l),
    /** For words that come from elsewhere, such as an error. They stay as they are if nobody has translated them. */
    known: (text: string) => tell(lang, text as Sentence),
  }), [lang]);
}

/** Tells the browser what language the page is in, so it breaks lines and picks a voice the right way. */
export function usePageLang(lang: Lang) {
  useEffect(() => {
    document.documentElement.lang = lang;
    return () => { document.documentElement.lang = "en"; };
  }, [lang]);
}

export function Tongues({ pick }: { pick: (l: Lang) => void }) {
  const { lang, t } = useWords();
  return (
    <div role="group" aria-label={t("Language")}>
      {LANGS.map(([code, name]) => <button key={code} lang={code} aria-pressed={code === lang} onClick={() => pick(code)}>{name}</button>)}
    </div>
  );
}
