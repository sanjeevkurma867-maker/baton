// A few answers are always wrong: a grain sits on the edge of a spot, or the tape shines. The mark on
// a seal therefore carries 128 sums. Each says whether six chosen answers hold an odd or an even number
// of ones. With them a phone can find the wrong answers and turn them round. This is an LDPC code, the
// kind Wi-Fi uses, read with the "min-sum" method.

export const BITS = 256;
export const SUMS = 128;

/** The same numbers on every phone, so both sides build the same code. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Which six answers each sum covers. Every answer is in three sums, and no two share more than one. */
const CODE = (() => {
  for (let seed = 1; ; seed++) {
    const roll = dice(seed);
    const rows: number[][] = Array.from({ length: SUMS }, () => []);
    let good = true;
    for (let bit = 0; bit < BITS && good; bit++) {
      const mine: number[] = [];
      while (mine.length < 3 && good) {
        const near = new Set(mine.flatMap((r) => rows[r]));
        const open = rows.map((_, r) => r).filter((r) => rows[r].length < 6 && !mine.includes(r) && !rows[r].some((b) => near.has(b)));
        const least = Math.min(...open.map((r) => rows[r].length));
        const next = open.filter((r) => rows[r].length === least);
        if (next.length) mine.push(next[(roll() * next.length) | 0]);
        else good = false;
      }
      for (const r of mine) rows[r].push(bit);
    }
    if (good) return Uint16Array.from(rows.flat());
  }
})();

export function sumsOf(bits: Uint8Array): Uint8Array {
  const out = new Uint8Array(SUMS);
  for (let r = 0; r < SUMS; r++) for (let k = 0; k < 6; k++) out[r] ^= bits[CODE[r * 6 + k]];
  return out;
}

/** How well some answers agree with the sums. Used to line a picture up before knowing the answers. */
export function agreement(soft: Float32Array, sums: Uint8Array): number {
  let total = 0;
  for (let r = 0; r < SUMS; r++) {
    let low = 1;
    let sign = sums[r] ? -1 : 1;
    for (let k = 0; k < 6; k++) {
      const v = soft[CODE[r * 6 + k]];
      if (v < 0) { sign = -sign; low = Math.min(low, -v); } else low = Math.min(low, v);
    }
    total += sign * low;
  }
  return total;
}

/** The nearest answers that fit every sum. Clear answers count for more than faint ones. */
export function repair(soft: Float32Array, sums: Uint8Array): Uint8Array | null {
  const note = new Float32Array(SUMS * 6);
  const total = Float32Array.from(soft);
  const bits = new Uint8Array(BITS);
  for (let round = 0; round < 50; round++) {
    for (let r = 0; r < SUMS; r++) {
      let low = Infinity;
      let next = Infinity;
      let where = 0;
      let sign = sums[r] ? -1 : 1;
      for (let k = 0; k < 6; k++) {
        const v = total[CODE[r * 6 + k]] - note[r * 6 + k];
        const size = Math.abs(v);
        if (v < 0) sign = -sign;
        if (size < low) { next = low; low = size; where = k; } else if (size < next) next = size;
      }
      for (let k = 0; k < 6; k++) {
        const i = r * 6 + k;
        const v = total[CODE[i]] - note[i];
        note[i] = 0.8 * (k === where ? next : low) * (v < 0 ? -sign : sign);
        total[CODE[i]] = v + note[i];
      }
    }
    for (let b = 0; b < BITS; b++) bits[b] = total[b] < 0 ? 1 : 0;
    if (sumsOf(bits).every((s, r) => s === sums[r])) return bits;
  }
  return null;
}
