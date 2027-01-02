// The music of the film. It is not a ready-made track: every note is written down here. It follows the words, so a
// new chord comes with a new thought, and it is quiet enough for a voice to stand in front of it.
import { bass, bell, boom, Ears, mallet, play, room, swell, filter, type Note, type Player } from "./band.ts";
import type { Story } from "./film/story.ts";
import { chance, mix } from "./film/time.ts";

/** One beat is a little more than half a second. Each section stretches it a bit, so that it ends with a sentence. */
const BEAT = 0.6;
// Keys: 60 is the middle C. `run` is played one by one, `held` all at once.
const CHORDS: Record<string, { low: number; run: number[]; held: number[] }> = {
  D: { low: 38, run: [50, 57, 62, 64, 66, 64, 62, 57], held: [57, 62, 66] }, G: { low: 43, run: [43, 50, 59, 62, 66, 62, 59, 50], held: [55, 59, 62, 66] },
  A: { low: 45, run: [45, 52, 59, 61, 64, 61, 59, 52], held: [57, 61, 64] }, Bm: { low: 35, run: [47, 54, 59, 62, 66, 62, 59, 54], held: [54, 59, 62, 66] },
  Em: { low: 40, run: [40, 47, 55, 59, 62, 59, 55, 47], held: [55, 59, 62, 64] }, "F#m": { low: 42, run: [42, 49, 57, 61, 64, 61, 57, 49], held: [57, 61, 64, 66] },
  "A/C#": { low: 37, run: [49, 52, 57, 61, 64, 61, 57, 52], held: [57, 61, 64] }, Dark: { low: 35, run: [], held: [47, 54, 55] },
};
type Layer = "run" | "keys" | "pick" | "damped" | "bass" | "held" | "kick" | "shaker" | "clap" | "hat" | "sticks";
/** A piece of the music: when it begins, its chords, and who plays how loud. `rise` makes it grow. */
type Section = { from: number; chords: string; rise?: boolean } & Partial<Record<Layer, number>>;

class Band {
  readonly keys: Ears;
  readonly strums: Ears;
  readonly low: Ears;
  readonly air: Ears;
  readonly light: Ears;
  private n = 0;
  constructor(seconds: number) { [this.keys, this.strums, this.low, this.air, this.light] = Array.from({ length: 5 }, () => new Ears(seconds)) as [Ears, Ears, Ears, Ears, Ears]; }
  /** Nobody is ever exactly on time, or equally loud twice. */
  human(note: Note): Note {
    const k = this.n++;
    return { ...note, at: Math.max(0, note.at + (chance(k + 0.21) - 0.5) * 0.013), loud: Math.min(1, note.loud * (0.91 + 0.18 * chance(k + 0.67))) };
  }
  play(who: Player, note: Note) { play(who === "piano" ? this.keys : who === "strings" ? this.air : who === "guitar" || who === "damped" ? this.strums : who === "kick" ? this.low : this.light, who, this.human(note)); }

  section(s: Section, until: number) {
    const beats = Math.max(1, Math.round((until - s.from) / BEAT)), beat = (until - s.from) / beats, names = s.chords.split(" "), bars = Math.max(1, Math.round(beats / 4));
    const has = (l: Layer) => s[l] ?? 0, grow = (b: number) => (s.rise ? mix(0.55, 1.12, b / beats) : 1);
    for (let bar = 0; bar < bars; bar++) {
      const chord = CHORDS[names[bar % names.length]], begin = bar * 4, end = bar === bars - 1 ? beats : begin + 4, at = (b: number) => s.from + b * beat;
      if (!chord) throw new Error(`There is no chord ${names[bar % names.length]}.`);
      if (has("held")) for (const [k, key] of chord.held.entries()) this.play("strings", { at: at(begin) - 0.06, key, long: (end - begin) * beat + 0.1, loud: 0.66 * has("held") * grow(begin + 2), side: (k - 1) * 0.35, attack: 0.3, release: 0.75 });
      if (has("keys")) for (const [b, k] of [[begin, 1], [begin + 2.5, 0.6]]) if (b < end) for (const [n, key] of [chord.low + 12, ...chord.held].entries()) this.play("piano", { at: at(b) + n * 0.014, key, long: (b === begin ? 2.4 : 1.4) * beat, loud: 0.62 * k * has("keys") * grow(b), side: (key - 58) / 60, release: 0.5 });
      if (has("bass")) for (const [b, long, k] of has("kick") ? [[0, 1.4, 1], [1.5, 0.45, 0.7], [2, 1.4, 0.9], [3.5, 0.45, 0.7]] : [[0, 3.7, 1]]) if (begin + b < end) bass(this.low, { at: at(begin + b), key: chord.low, long: long * beat, loud: k * has("bass") * grow(begin + b) });
      for (let h = 0; h < (end - begin) * 2; h++) {
        const b = begin + h / 2, now = at(b), strong = h % 4 === 0 ? 1 : h % 2 === 0 ? 0.86 : 0.74;
        if (has("run") && chord.run.length) { const key = chord.run[h % 8]; this.play("piano", { at: now, key, long: beat * 1.5, loud: 0.5 * strong * has("run") * grow(b), side: (key - 58) / 50, release: 0.6 }); }
        if (has("pick") && chord.run.length) { const key = [chord.run[0], ...chord.held, chord.held[0] + 12][[0, 2, 3, 1, 4, 2, 3, 1][h % 8] % (chord.held.length + 2)]; this.play("guitar", { at: now, key, long: beat * 1.3, loud: 0.6 * strong * has("pick") * grow(b), side: -0.25 + (key - 58) / 60, release: 0.3 }); }
        if (has("hat") && h % 2) this.play("hat", { at: now, key: 42, long: 0.3, loud: 0.42 * has("hat") * grow(b), side: 0.3 });
      }
      for (let q = 0; q < (end - begin) * 4; q++) {
        const b = begin + q / 4, now = at(b), step = q % 16;
        if (has("damped") && [0, 3, 6, 8, 10, 12, 14].includes(step)) this.play("damped", { at: now, key: [chord.low + 12, chord.low + 12, chord.low + 19, chord.low + 12, chord.low + 24, chord.low + 12, chord.low + 19][[0, 3, 6, 8, 10, 12, 14].indexOf(step)], long: beat * 0.34, loud: (step % 4 ? 0.46 : 0.6) * has("damped") * grow(b), side: 0.28, release: 0.06 });
        if (has("sticks") && [0, 3, 6, 9, 12, 14].includes(step)) { const k = [0, 3, 6, 9, 12, 14].indexOf(step), tones = [...chord.held.slice(-3).map((key) => key + 12), chord.held[chord.held.length - 2] + 24]; mallet(this.strums, this.human({ at: now, key: tones[[0, 2, 1, 2, 0, 3][k]], long: 0, loud: 0.62 * (k ? 0.75 : 1) * has("sticks") * grow(b), side: k % 2 ? -0.4 : 0.15 })); }
        if (has("shaker")) this.play("shaker", { at: now - 0.018, key: 70, long: 0.12, loud: [0.5, 0.26, 0.4, 0.26][q % 4] * has("shaker") * grow(b), side: -0.3 });
        if (has("kick") && (step === 0 || step === 8 || (step === 6 && bar % 2 === 1))) this.play("kick", { at: now, key: 36, long: 0.4, loud: (step === 6 ? 0.5 : 0.74) * has("kick") * grow(b) });
        if (has("clap") && step % 8 === 4) this.play("clap", { at: now - 0.04, key: 39, long: 0.4, loud: 0.56 * has("clap") * grow(b), side: 0.1 });
      }
    }
  }
  /** Three notes for three stripes. They come with the name of every part, and with the name at the end. */
  sign(at: number, dark = false, step = 0.17, loud = 0.5) {
    for (const [k, key] of (dark ? [66, 71, 74] : [69, 74, 78]).entries()) {
      play(this.keys, "piano", { at: at + k * step, key, long: 0.9, loud: loud + k * 0.05, side: -0.2 + k * 0.2, release: 0.7 });
      bell(this.strums, { at: at + k * step, key: key + 12, long: 1.5, loud: loud * 0.55, side: 0.3 - k * 0.25 });
    }
  }

  /** Brings them all together in one room. */
  mix(): Ears {
    const all = new Ears(this.keys.l.length / 48_000), far = new Ears(all.l.length / 48_000);
    this.keys.each((x) => { filter(x, "high", 90); filter(x, "low", 6200); });
    this.strums.each((x) => { filter(x, "high", 110); filter(x, "low", 7000); });
    this.air.each((x) => { filter(x, "high", 130); filter(x, "low", 5200); });
    this.low.each((x) => { filter(x, "high", 34); filter(x, "low", 3000); });
    this.light.each((x) => { filter(x, "high", 420); filter(x, "low", 11000); });
    for (const [part, loud, send] of [[this.keys, 2.2, 0.5], [this.strums, 2, 0.42], [this.air, 0.9, 0.8], [this.low, 0.42, 0.05], [this.light, 2.2, 0.4]] as const) { all.add(part, loud); far.add(part, loud * send); }
    far.each((x) => filter(x, "high", 170));
    all.add(room(far, 1.9, { bright: 4200 }), 0.9);
    // Room for the voice: this is where people understand consonants.
    return all.each((x) => { filter(x, "bell", 2600, 0.7, -4.5); filter(x, "bell", 420, 0.8, -1.5); });
  }
}

/** Who plays what in each part. */
const scores: Record<number, (film: Story, band: Band) => Section[]> = {
  1: (film, band) => {
    const at = (l: Parameters<Story["said"]>[0]) => film.said(l).at, brick = film.word("1.1", "brick") - 0.1, baton = film.word("1.6", "Baton") - 0.3, end = film.word("1.5", "itself");
    // A dark sound comes closer, the box opens, and there it lies.
    for (const [key, loud] of [[47, 0.5], [54, 0.4]]) play(band.air, "strings", { at: 0.15, key, long: brick - 0.1, loud, attack: 1.6, release: 1.4 });
    for (const key of [35, 47, 54]) play(band.keys, "piano", { at: brick, key, long: 2, loud: 0.66, release: 1.2 });
    for (const key of [47, 54, 59, 62]) play(band.air, "strings", { at: brick - 0.05, key, long: at("1.2") - brick + 0.4, loud: 0.46, attack: 0.12, release: 1 });
    boom(band.low, brick, 0.95);
    band.sign(baton + 0.32, false, 0.2, 0.56);
    bell(band.strums, { at: baton + 0.92, key: 93, long: 2.4, loud: 0.34 });
    return [
      { from: at("1.2"), chords: "Bm G", run: 0.8, held: 0.6, bass: 0.55 }, { from: at("1.3") - 0.3, chords: "Em G F#m", run: 0.85, held: 0.7, bass: 0.65, hat: 0.5, sticks: 0.5, rise: true },
      { from: at("1.4") - 0.2, chords: "Bm A G", damped: 0.95, bass: 0.8, kick: 0.6, held: 0.5, hat: 0.5 }, { from: at("1.5") - 0.15, chords: "Em F#m", keys: 0.7, held: 0.75, bass: 0.6 },
      { from: end + 0.45, chords: "", held: 0 }, { from: baton, chords: "D G", run: 0.95, held: 0.9, bass: 0.85, kick: 0.5, shaker: 0.35 },
    ];
  },
  2: (film) => [
    { from: 0, chords: "D G", pick: 0.85 }, { from: film.word("2.1", "This"), chords: "D G Bm", pick: 0.9, bass: 0.5, shaker: 0.35 }, { from: film.said("2.2").at - 0.2, chords: "G D A", pick: 0.9, bass: 0.65, shaker: 0.5, sticks: 0.45, held: 0.4, kick: 0.35 },
    { from: film.said("2.3").at, chords: "Bm G Em", damped: 0.85, bass: 0.7, held: 0.5, hat: 0.4, kick: 0.3 }, { from: film.said("2.4").at - 0.3, chords: "Bm G A", run: 0.75, held: 0.8, bass: 0.5 },
  ],
  3: (film) => [
    { from: 0, chords: "D A/C# Bm", keys: 0.9, held: 0.65, bass: 0.6 }, { from: film.said("3.2").at - 0.3, chords: "G Em A", keys: 0.75, run: 0.6, held: 0.85, bass: 0.7, kick: 0.4, rise: true },
  ],
  4: (film) => [
    { from: 0, chords: "D G D", pick: 0.85, bass: 0.55, shaker: 0.3 }, { from: film.said("4.2").at, chords: "Bm G D A", pick: 0.85, bass: 0.7, shaker: 0.45, kick: 0.4, held: 0.35 },
    { from: film.said("4.3").at, chords: "G D Em A", pick: 0.75, run: 0.55, bass: 0.8, kick: 0.55, shaker: 0.5, clap: 0.35 }, { from: film.said("4.4").at, chords: "G A Bm D G", run: 0.85, sticks: 0.45, bass: 0.85, kick: 0.6, shaker: 0.5, clap: 0.45, held: 0.55 },
  ],
  5: (film, band) => {
    const at = (l: Parameters<Story["said"]>[0]) => film.said(l).at, brick = at("5.4") + 2.48, roll = film.word("5.4", "Some");
    for (const [key, loud] of [[47, 0.62], [54, 0.5], [55, 0.42]]) play(band.air, "strings", { at: at("5.4") - 0.1, key, long: roll - at("5.4"), loud, attack: 0.5, release: 0.9 });
    boom(band.low, brick, 0.85);
    for (const key of [35, 47]) play(band.keys, "piano", { at: brick, key, long: 1.6, loud: 0.62, release: 1 });
    return [
      { from: 0, chords: "Bm Bm G", damped: 0.95, bass: 0.7, hat: 0.5 }, { from: at("5.2"), chords: "Bm G D A", damped: 0.85, bass: 0.8, kick: 0.55, hat: 0.5, held: 0.45 }, { from: at("5.3"), chords: "G A", damped: 0.7, run: 0.6, bass: 0.8, kick: 0.55, hat: 0.5, held: 0.5 },
      { from: at("5.4") - 0.1, chords: "", held: 0 }, { from: roll, chords: "Em F#m G", held: 0.85, run: 0.5, bass: 0.6, hat: 0.35 }, { from: at("5.5"), chords: "Bm G Em F#m", sticks: 0.7, damped: 0.75, bass: 0.75, kick: 0.5, hat: 0.55 },
      { from: at("5.6") - 0.2, chords: "Bm G F#m", damped: 0.95, bass: 0.9, kick: 0.7, hat: 0.6, held: 0.6, rise: true }, { from: at("5.7"), chords: "D G Bm A", run: 0.95, held: 0.85, bass: 0.9, kick: 0.6, shaker: 0.5, clap: 0.45 },
    ];
  },
  6: (film) => [
    { from: 0, chords: "D G A", pick: 0.9, bass: 0.6, shaker: 0.4 }, { from: film.said("6.2").at, chords: "G D", pick: 0.8, run: 0.6, bass: 0.75, shaker: 0.5, kick: 0.5 },
    { from: film.said("6.3").at, chords: "Bm G Em F#m", damped: 0.9, bass: 0.75, hat: 0.5, held: 0.55, kick: 0.4 }, { from: film.said("6.4").at, chords: "G D", run: 0.9, held: 0.8, bass: 0.85, kick: 0.5, clap: 0.35, shaker: 0.4 },
  ],
  7: (film) => [
    { from: 0, chords: "Bm D G A", sticks: 0.8, bass: 0.75, kick: 0.7, shaker: 0.6 }, { from: film.said("7.2").at, chords: "Bm D G A", sticks: 0.8, damped: 0.75, bass: 0.85, kick: 0.7, shaker: 0.6, hat: 0.4 },
    { from: film.said("7.3").at, chords: "Em Bm G F#m", sticks: 0.45, held: 0.8, bass: 0.6, hat: 0.35 }, { from: film.said("7.4").at, chords: "Bm G D A", sticks: 0.75, damped: 0.7, bass: 0.9, kick: 0.7, shaker: 0.6, clap: 0.45, held: 0.5 },
  ],
  8: (film) => [
    { from: 0, chords: "D Bm G A", pick: 0.75, sticks: 0.55, bass: 0.65, shaker: 0.4 }, { from: film.said("8.2").at - 0.1, chords: "G D A", run: 0.7, sticks: 0.5, bass: 0.8, kick: 0.6, shaker: 0.5, clap: 0.35 },
    { from: film.said("8.3").at - 0.1, chords: "Bm G A", keys: 0.85, held: 0.9, bass: 0.65 }, { from: film.said("8.4").at - 0.1, chords: "D G", pick: 0.8, bass: 0.75, shaker: 0.45, kick: 0.45 },
    { from: film.said("8.5").at, chords: "Bm G D A", run: 0.75, bass: 0.8, kick: 0.5, held: 0.55, shaker: 0.4 }, { from: film.said("8.6").at - 0.1, chords: "G D", pick: 0.8, sticks: 0.5, bass: 0.75, shaker: 0.45 },
    { from: film.said("8.7").at - 0.1, chords: "Bm A G A", sticks: 0.85, damped: 0.85, bass: 0.9, kick: 0.7, hat: 0.5, held: 0.75, rise: true },
    ...(film.reel.says.some((s) => s.line === "8.8") ? [{ from: film.said("8.8").at - 0.1, chords: "D G Bm A", run: 0.85, sticks: 0.5, held: 0.65, bass: 0.9, kick: 0.6, shaker: 0.5, clap: 0.45 }] : []),
  ],
  9: (film, band) => {
    const begin = film.said("9.2").at - 0.35, baton = film.word("9.2", "That", 1) - 0.05, { seconds } = film.reel, rest = seconds - baton;
    swell(band.light, baton - 1.9, 1.9, 0.3);
    play(band.light, "crash", { at: baton, key: 49, long: rest, loud: 0.25, release: 0.8 });
    boom(band.low, baton, 0.8);
    bass(band.low, { at: baton, key: 38, long: rest - 0.9, loud: 0.8, release: 0.9 });
    for (const [k, key] of [38, 50, 57, 62, 66, 69].entries()) play(band.keys, "piano", { at: baton + k * 0.022, key, long: rest, loud: 0.68, side: (key - 55) / 40, release: 0.5 });
    for (const [k, key] of [50, 57, 62, 66, 69, 74].entries()) play(band.air, "strings", { at: baton - 0.05, key, long: rest - 1, loud: 0.66, side: (k - 2.5) * 0.25, attack: 0.16, release: 1.1 });
    band.sign(baton + 0.3, false, 0.24, 0.6);
    bell(band.strums, { at: baton + 1.1, key: 93, long: 2.8, loud: 0.42 });
    play(band.keys, "piano", { at: baton + 1.1, key: 81, long: 2.5, loud: 0.58, release: 0.8 });
    return [{ from: 0, chords: "Bm G D A", run: 0.65, held: 0.6, bass: 0.5 }, { from: begin, chords: "G A", keys: 0.75, held: 0.95, bass: 0.7, rise: true }, { from: baton, chords: "", held: 0 }];
  },
};

export function music(film: Story, seconds: number): Ears {
  const { part } = film.reel, band = new Band(seconds), sections = scores[part](film, band);
  for (const [k, s] of sections.entries()) if (s.chords) band.section(s, sections[k + 1]?.from ?? film.reel.seconds);
  if (part > 1) band.sign(0.06, part === 5);
  return band.mix();
}
