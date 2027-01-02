// Brings the voice, the music and the sounds together, so that every word can be understood.
import { writeFileSync } from "node:fs";
import { Ears, filter, limit, load, loudness, RATE } from "./band.ts";
import type { Reel } from "./camera.ts";
import { effects } from "./effects.ts";
import { Story, type Facts } from "./film/story.ts";
import { clamp, mix } from "./film/time.ts";
import { music } from "./music.ts";
import { CACHE } from "./voice.ts";

/** How loud the voice is, and how much softer the music is without it and behind it. In LUFS. */
const VOICE = -16, MUSIC = -23, BEHIND = -10.5, WHOLE = -14.5;
/** What still rings when a part is over. It goes on in the next one. */
const RING = 3;
const gain = (db: number) => 10 ** (db / 20);

/** A bit more even, and clear. */
function polish(x: Float32Array) {
  filter(x, "high", 72);
  filter(x, "bell", 290, 0.9, -1.8);
  filter(x, "bell", 3300, 0.7, 1.8);
  filter(x, "shelf", 9000, 0.7, 1.2);
  let env = 0;
  const [quick, slow] = [1 - Math.exp(-1 / (0.006 * RATE)), 1 - Math.exp(-1 / (0.11 * RATE))], top = gain(-19);
  for (let i = 0; i < x.length; i++) {
    const now = Math.abs(x[i]);
    env += (now - env) * (now > env ? quick : slow);
    if (env > top) x[i] *= (top / env) ** 0.45;
  }
  return x;
}

export type Layers = { voice: Ears; music: Ears; effects: Ears; seconds: number };
/** All that can be heard in one part, each layer on its own. */
export function layers(reel: Reel, facts: Facts): Layers {
  const film = new Story(reel, facts), seconds = reel.seconds, all = seconds + RING, voice = new Ears(all);
  const speech: [number, number][] = [];
  for (const s of reel.says) {
    const one = polish(Float32Array.from(load(s.file, `${CACHE}/sounds`).l)), ears = { l: one, r: one };
    const k = gain(VOICE - loudness(ears).all);
    for (let i = 0; i < one.length; i++) one[i] *= k;
    voice.add(Object.assign(new Ears(0), ears), 1, s.at);
    for (const w of s.words) {
      const last = speech[speech.length - 1], [a, b] = [s.at + w.from, s.at + w.to];
      if (last && a - last[1] < 0.62) last[1] = Math.max(last[1], b); else speech.push([a, b]);
    }
  }
  // The hardest consonants are held back, so that the rest of the film can be louder.
  limit(voice, gain(-3.5));

  // The music steps back a little before somebody speaks, and comes back slowly.
  const back = new Float32Array(Math.ceil(all * 200));
  for (const [a, b] of speech) for (let i = Math.max(0, Math.floor((a - 0.3) * 200)); i < Math.min(back.length, (b + 0.75) * 200); i++) { const t = i / 200, k = clamp(t < a ? 1 - (a - t) / 0.3 : t > b ? 1 - (t - b) / 0.75 : 1); back[i] = Math.max(back[i], k * k * (3 - 2 * k)); }
  const behind = (x: Float32Array, db: number) => { for (let i = 0; i < x.length; i++) { const p = (i / RATE) * 200, k = Math.min(back.length - 2, Math.floor(p)); x[i] *= gain(db * mix(back[k], back[k + 1], clamp(p - k))); } };
  const band = music(film, all), up = gain(MUSIC - loudness({ l: band.l.subarray(0, seconds * RATE), r: band.r.subarray(0, seconds * RATE) }).all);
  band.each((x) => { for (let i = 0; i < x.length; i++) x[i] *= up; });
  band.each((x) => behind(x, BEHIND));
  const noises = effects(film, facts, all);
  noises.each((x) => behind(x, -3.5));
  return { voice, music: band, effects: noises, seconds };
}

/** The whole sound of some parts, one after the other, and as loud as it should be. */
export function together(parts: Layers[]) {
  const seconds = parts.reduce((sum, p) => sum + p.seconds, 0), all = new Ears(seconds);
  let at = 0;
  for (const p of parts) {
    for (const one of [p.voice, p.music, p.effects]) all.add(one, 1, at);
    at += p.seconds;
  }
  // The film ends in silence, and not with a cut.
  for (let i = 0, n = Math.min(all.l.length, 0.5 * RATE); i < n; i++) { const k = i / n, p = all.l.length - 1 - i; all.l[p] *= k; all.r[p] *= k; }
  const up = gain(WHOLE - loudness(all).all);
  all.each((x) => { for (let i = 0; i < x.length; i++) x[i] *= up; });
  const held = limit(all, gain(-1.4));
  return { all, held };
}

export function save(file: string, { l, r }: { l: Float32Array; r: Float32Array }) {
  const bytes = Buffer.alloc(44 + l.length * 8);
  bytes.write("RIFF"); bytes.writeUInt32LE(36 + l.length * 8, 4); bytes.write("WAVEfmt ", 8); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(3, 20); bytes.writeUInt16LE(2, 22);
  bytes.writeUInt32LE(RATE, 24); bytes.writeUInt32LE(RATE * 8, 28); bytes.writeUInt16LE(8, 32); bytes.writeUInt16LE(32, 34); bytes.write("data", 36); bytes.writeUInt32LE(l.length * 8, 40);
  for (let i = 0; i < l.length; i++) { bytes.writeFloatLE(l[i], 44 + i * 8); bytes.writeFloatLE(r[i], 48 + i * 8); }
  writeFileSync(file, bytes);
}
