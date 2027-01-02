// The spoken words as a file that YouTube can read, and the list of parts for the text below the video.
import type { Reel } from "./camera.ts";
import { rows, TITLES } from "./film/story.ts";
import { clock, LEAD } from "./film/time.ts";

/** When each part begins in the whole film. */
const starts = (reels: Reel[]) => reels.map((_, k) => reels.slice(0, k).reduce((sum, r) => sum + r.seconds, 0));
const stamp = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${(s % 60).toFixed(3).padStart(6, "0")}`;

export function subtitles(reels: Reel[]) {
  const cues = reels.flatMap((reel, n) => reel.says.flatMap((s) => rows(s).map(([a, b]) => {
    const at = starts(reels)[n] + s.at;
    return { from: at + s.words[a].from, to: at + (s.words[b]?.from ?? s.seconds + 0.2), text: s.words.slice(a, b).map((w) => w.text).join(" ") };
  })));
  return `WEBVTT\n\n${cues.map((c, k) => `${stamp(Math.max(0, c.from - 0.05))} --> ${stamp(Math.min(c.to, (cues[k + 1]?.from ?? Infinity) - 0.06))}\n${c.text}\n`).join("\n")}`;
}
/** YouTube makes chapters out of this. The first one has to begin at 0:00. */
export const chapters = (reels: Reel[]) => starts(reels).map((s, k) => `${clock(k ? s + LEAD * 0.2 : 0)} ${TITLES[reels[k].part]}`).join("\n");
