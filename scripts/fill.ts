// Puts something measured into a document, between its two markers, so that nobody has to copy numbers.
import { readFileSync, writeFileSync } from "node:fs";

export function fill(file: string, name: string, lines: string[]) {
  const at = new URL(`../${file}`, import.meta.url);
  const [start, end] = [`<!-- ${name}:start -->`, `<!-- ${name}:end -->`];
  const text = readFileSync(at, "utf8");
  const [a, b] = [text.indexOf(start), text.indexOf(end)];
  if (a < 0 || b < a) throw new Error(`${file} has no place for "${name}"`);
  writeFileSync(at, `${text.slice(0, a + start.length)}\n${lines.join("\n")}\n${text.slice(b)}`);
}

export const show = (n: number) => n.toLocaleString("en-US");
