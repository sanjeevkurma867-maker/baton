// Two things that a phone can only measure by moving: how high the seeds stand above the paper, and
// whether a cut runs through the printed lines.
import { LABEL, leanOf, POINTS, viewOf, type Corners, type Frame, type Gray, type Lens, type Pt } from "./find.ts";
import { turnBack } from "./flat.ts";

/** One millimetre on the label, in sides of the printed square. */
export const MM = 1 / LABEL.side;

export type Height = { mm: number; off: number };
/** One picture: where the square is in it, and how far the seeds are from where they started. */
type Shown = { corners: Corners; width: number; height: number; lens?: number; turn: number; move: Pt };
type Seen = { lean: Pt; move: Pt };

/** Somebody may film for a long time, and a phone has to keep up. */
export const ENOUGH_TO_KEEP = 24;

/** Seeds move against the paper as the camera leans over, by their height times the lean. */
export class Heights {
  private shown: Shown[] = [];
  count = 0; // all the pictures so far, also the ones it no longer needs
  private lens: Lens;
  constructor(lens: Lens) { this.lens = lens; }

  add({ corners }: Pick<Frame, "corners">, { width, height, lens }: Omit<Gray, "data">, turn: number, move: Pt) {
    this.count++;
    const one: Shown = { corners, width, height, lens, turn, move };
    if (this.shown.length < ENOUGH_TO_KEEP) return void this.shown.push(one);
    // The new picture takes the place of the one from the most similar side, so all the others stay.
    const lean = this.leanIn(one);
    const far = this.shown.map((s) => this.leanIn(s)).map((l) => Math.hypot(l.x - lean.x, l.y - lean.y));
    this.shown[far.indexOf(Math.min(...far))] = one;
  }

  /** Worked out again each time, because the phone gets to know its lens better with every picture. */
  private leanIn = (s: Shown) => turnBack(leanOf(viewOf(s, { ...s, lens: this.lens.of(s) })), s.turn);

  /** The height in millimetres and how far off it may be. Null until the phone has moved enough. */
  get value(): Height | null {
    if (this.shown.length < 5) return null;
    const all = this.shown.map((s): Seen => ({ lean: this.leanIn(s), move: s.move }));
    // A shadow or a reflection can spoil a picture. So first find the height that most pictures agree on.
    const miss = ({ lean, move }: Seen, tall: number, x: number, y: number) => Math.hypot(move.x - tall * lean.x - x, move.y - tall * lean.y - y);
    let [least, good] = [Infinity, all];
    for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
      const [p, q] = [all[i], all[j]];
      const [lx, ly] = [p.lean.x - q.lean.x, p.lean.y - q.lean.y];
      const long = lx * lx + ly * ly;
      if (long < 0.01) continue;
      const tall = (lx * (p.move.x - q.move.x) + ly * (p.move.y - q.move.y)) / long;
      const x = (p.move.x + q.move.x - tall * (p.lean.x + q.lean.x)) / 2;
      const y = (p.move.y + q.move.y - tall * (p.lean.y + q.lean.y)) / 2;
      const misses = all.map((s) => miss(s, tall, x, y));
      const middle = [...misses].sort((a, b) => a - b)[all.length >> 1];
      if (middle < least) {
        least = middle;
        good = all.filter((_, k) => misses[k] < Math.max(3 * middle, 0.15 * MM));
      }
    }
    const n = good.length;
    if (n < 5) return null;
    const mean = (of: (s: Seen) => number) => good.reduce((a, s) => a + of(s), 0) / n;
    const [lx, ly, mx, my] = [mean((s) => s.lean.x), mean((s) => s.lean.y), mean((s) => s.move.x), mean((s) => s.move.y)];
    let [up, down] = [0, 0];
    for (const { lean, move } of good) {
      up += (lean.x - lx) * (move.x - mx) + (lean.y - ly) * (move.y - my);
      down += (lean.x - lx) ** 2 + (lean.y - ly) ** 2;
    }
    if (down < 0.02) return null;
    const tall = up / down;
    const rest = good.reduce((a, s) => a + miss(s, tall, mx - tall * lx, my - tall * ly) ** 2, 0);
    // Even a perfect fit is never trusted beyond a twentieth of a millimetre a picture.
    const spread = Math.max(Math.sqrt(rest / (2 * n - 3)), 0.05 * MM);
    return { mm: tall / MM, off: spread / Math.sqrt(down) / MM };
  }
}

/** The average of the middle half. Where a lamp shines on the tape, a line seems to lie somewhere else for a few pictures. */
function middle(all: number[]): number {
  const some = all.toSorted((a, b) => a - b).slice(all.length >> 2, all.length - (all.length >> 2));
  return some.reduce((a, b) => a + b, 0) / some.length;
}

/** The printed lines, averaged over all the pictures. A knife that follows the opening crosses two of
 *  them, and nobody puts the halves back together perfectly. */
export class Lines {
  private seen = [0, 1, 2, 3].map(() => Array.from({ length: POINTS }, (): number[] => []));
  add(edges: Frame["edges"], turn: number) {
    for (let side = 0; side < 4; side++) edges[(side + turn) % 4].forEach((v, k) => {
      if (v === v && this.seen[side][k].push(v) > 40) this.seen[side][k].shift();
    });
  }

  /** The biggest jump that two opposite lines share, in millimetres. */
  get jump(): number {
    const jumps = this.seen.map((_, side) => this.jumpIn(side));
    const pair = (a: number, b: number) => {
      const [p, q] = [jumps[a], jumps[b]];
      return Math.abs(p.at - (1 - q.at)) < 0.2 && p.size * q.size > 0 ? Math.min(Math.abs(p.size), Math.abs(q.size)) / MM : 0;
    };
    return Math.max(pair(0, 2), pair(1, 3));
  }

  /** The best fit of a smooth curve with one jump in it. */
  private jumpIn(side: number): { at: number; size: number } {
    const spots: [number, number][] = [];
    this.seen[side].forEach((all, k) => { if (all.length) spots.push([k / (POINTS - 1), middle(all)]); });
    let best = { at: 0.5, size: 0, rest: Infinity };
    for (let cut = 0.18; cut <= 0.82; cut += 0.02) {
      const m = Array.from({ length: 4 }, () => new Float64Array(5));
      let total = 0;
      for (const [t, v] of spots) {
        const row = [1, t, t * t, t > cut ? 1 : 0, v];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) m[i][j] += row[i] * row[j];
        total += v * v;
      }
      const right = m.map((row) => row[4]);
      for (let i = 0; i < 4; i++) {
        const top = m.slice(i).reduce((a, _, k) => (Math.abs(m[i + k][i]) > Math.abs(m[a][i]) ? i + k : a), i);
        [m[i], m[top]] = [m[top], m[i]];
        for (let k = 0; k < 4; k++) if (k !== i) {
          const f = m[k][i] / m[i][i];
          for (let j = i; j < 5; j++) m[k][j] -= f * m[i][j];
        }
      }
      const answer = m.map((row, i) => row[4] / row[i]);
      const rest = total - answer.reduce((n, a, i) => n + a * right[i], 0);
      if (rest < best.rest) best = { at: cut, size: answer[3], rest };
    }
    return best;
  }
}
