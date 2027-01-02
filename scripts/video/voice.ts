// The sound of every sentence, and when each of its words is spoken: your own voice where you have recorded one,
// and otherwise a computer's.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { lines, type Line } from "./lines.ts";

export const run = promisify(execFile);
export const OUT = "video", CACHE = "node_modules/.cache";
export const all = Object.keys(lines) as Line[];
export const partOf = (line: Line) => Number(line.split(".")[0]);
/** A sentence that changes needs a new recording, so its name depends on its words. */
const name = (line: Line) => `${line}-${createHash("sha256").update(lines[line]).digest("hex").slice(0, 6)}`;
export const ownFile = (line: Line) => `${OUT}/voice/${name(line)}.wav`;
mkdirSync(`${OUT}/voice`, { recursive: true });
mkdirSync(CACHE, { recursive: true });

/** A small program that a Mac can run. It is made once, and again when it changes. */
const making = new Map<string, Promise<string>>();
export function tool(what: string) {
  const [from, to] = [`scripts/video/${what}.swift`, `${CACHE}/${what}`];
  const made = making.get(what) ?? (async () => {
    if (!existsSync(to) || statSync(to).mtimeMs < statSync(from).mtimeMs) await run("swiftc", ["-suppress-warnings", "-O", from, "-o", to]);
    return to;
  })();
  making.set(what, made);
  return made;
}

/** One word as it is written in the film, and from when to when it is spoken. */
export type Word = { text: string; from: number; to: number };
export type Sound = { file: string; seconds: number; words: Word[]; own: boolean };
export const secondsOf = async (file: string) => Number(/duration: ([\d.]+)/.exec((await run("afinfo", [file])).stdout)![1]);
/** "₹20,000" is not a word that every computer voice knows. */
const spoken = (words: string) => words.replace(/₹([\d,]+)/g, (_, n: string) => `${n.replaceAll(",", "")} rupees`);

/** How unlike two words are, from 0 to 1. */
function unlike(a: string, b: string) {
  const [x, y] = [a, b].map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) row = row.reduce<number[]>((next, up, j) => [...next, j ? Math.min(up + 1, next[j - 1] + 1, row[j - 1] + Number(x[i - 1] !== y[j - 1])) : i], []);
  return row[y.length] / Math.max(1, x.length, y.length);
}
/** Lays the words that were heard next to the words that are written. What was not understood gets the time in between. */
function match(written: string[], heard: Word[], seconds: number): Word[] {
  const [n, m] = [written.length, heard.length];
  const cost = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i && j ? Infinity : (i + j) * 0.7)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) cost[i][j] = Math.min(cost[i - 1][j] + 0.7, cost[i][j - 1] + 0.7, cost[i - 1][j - 1] + unlike(written[i - 1], heard[j - 1].text));
  const at: (Word | null)[] = written.map(() => null);
  for (let i = n, j = m; i && j; ) {
    if (cost[i][j] === cost[i - 1][j - 1] + unlike(written[i - 1], heard[j - 1].text)) at[--i] = heard[--j];
    else if (cost[i][j] === cost[i - 1][j] + 0.7) i--;
    else j--;
  }
  return written.map((text, i) => {
    if (at[i]) return { text, from: at[i]!.from, to: at[i]!.to };
    const before = at.slice(0, i).findLastIndex(Boolean), after = at.findIndex((w, k) => k > i && w);
    const [a, b] = [before < 0 ? 0 : at[before]!.to, after < 0 ? seconds : at[after]!.from], count = (after < 0 ? n : after) - before - 1, k = i - before - 1;
    return { text, from: a + ((b - a) * k) / count, to: a + ((b - a) * (k + 1)) / count };
  });
}

export async function speak(line: Line): Promise<Sound> {
  const own = existsSync(ownFile(line));
  const file = own ? ownFile(line) : `${CACHE}/voice-${name(line)}.wav`, list = `${file.replace(/^.*\//, `${CACHE}/`)}.json`;
  if (!existsSync(file)) await run("say", ["-v", process.env.VOICE ?? "Aman", "-r", "168", "--file-format=WAVE", "--data-format=LEF32@48000", "-o", file, spoken(lines[line])]);
  if (!existsSync(list) || statSync(list).mtimeMs < statSync(file).mtimeMs) {
    const seconds = await secondsOf(file);
    const { words } = JSON.parse((await run(await tool("words"), [file])).stdout) as { words: { word: string; from: number; to: number }[] };
    writeFileSync(list, JSON.stringify({ seconds, words: match(lines[line].split(" "), words.map(({ word, from, to }) => ({ text: word, from, to })), seconds) }));
  }
  return { file, own, ...JSON.parse(readFileSync(list, "utf8")) as { seconds: number; words: Word[] } };
}
