// The sound of every sentence: your own voice where you have recorded one, and otherwise a computer's.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync } from "node:fs";
import { promisify } from "node:util";
import type { Sound } from "./camera.ts";
import { lines, type Line } from "./lines.ts";

export const run = promisify(execFile);
export const OUT = "video";
export const all = Object.keys(lines) as Line[];
export const partOf = (line: Line) => Number(line.split(".")[0]);
/** A sentence that changes needs a new recording, so its name depends on its words. */
const name = (line: Line) => `${line}-${createHash("sha256").update(lines[line]).digest("hex").slice(0, 6)}`;
export const ownFile = (line: Line) => `${OUT}/voice/${name(line)}.wav`;
mkdirSync(`${OUT}/voice`, { recursive: true });

export const secondsOf = async (file: string) => Number(/duration: ([\d.]+)/.exec((await run("afinfo", [file])).stdout)![1]);
/** "₹20,000" is not a word that every computer voice knows. */
const spoken = (words: string) => words.replace(/₹([\d,]+)/g, (_, n: string) => `${n.replaceAll(",", "")} rupees`);

export async function speak(line: Line): Promise<Sound & { own: boolean }> {
  const own = existsSync(ownFile(line));
  const file = own ? ownFile(line) : `node_modules/.cache/voice-${name(line)}.aiff`;
  if (!existsSync(file)) await run("say", ["-v", process.env.VOICE ?? "Aman", "-r", "168", "-o", file, spoken(lines[line])]);
  return { file, seconds: await secondsOf(file), own };
}
