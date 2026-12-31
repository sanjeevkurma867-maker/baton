// The app speaks more than English. The English sentence is the key, and the type checker makes sure
// that every sentence on the screen is in both of the other languages.
import { hi } from "./words/hi.ts";
import { te } from "./words/te.ts";

export type Lang = "en" | "te" | "hi";
/** Every sentence the phones can say. */
export type Sentence = keyof typeof te;
export type Values = Record<string, string | number>;
/** A sentence, or a sentence with gaps like {who} and what goes into them. */
export type Line = Sentence | readonly [Sentence, Values];

export const LANGS: readonly [Lang, string, string][] = [["en", "English", "en-IN"], ["te", "తెలుగు", "te-IN"], ["hi", "हिन्दी", "hi-IN"]];
export const BOOKS: Record<Exclude<Lang, "en">, Record<string, string>> = { te, hi };
/** For things people can do something about. Anything else that goes wrong stays in English. */
export const oops = (text: Sentence) => new Error(text);

export function tell(lang: Lang, line: Line): string {
  const [english, values] = typeof line === "string" ? [line, {} as Values] : line;
  const look = (s: string) => (lang === "en" ? s : BOOKS[lang][s] ?? s);
  // What goes into a gap may be a word that needs translating too, such as "courier".
  return look(english).replace(/\{(\w+)\}/g, (_, k: string) => look(String(values[k] ?? "")));
}
