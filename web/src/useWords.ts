import { createContext, use, useEffect, useMemo } from "react";
import { tell, type Lang, type Line, type Sentence, type Values } from "./words.ts";

export const Language = createContext<Lang>("en");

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
