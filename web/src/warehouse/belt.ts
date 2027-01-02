// Six boxes on a conveyor belt, and the camera that hangs over it. Only the pictures are drawn. The code that learns
// the seals and reads them again is the code on the phones. It runs in a worker, so the page never has to wait for it.
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { disturb, draw, hang, photograph, pose, scatter, sweep, type Camera, type Grain, type Label } from "../../../shared/seal/draw.ts";
import type { Corners, Gray } from "../../../shared/seal/find.ts";
import type { Dot, Sealed } from "../../../shared/seal/seal.ts";
import { Session, type Want, type Why } from "../../../shared/seal/session.ts";

type Dice = () => number;
/** In millimetres: how long, how wide and how high each box is. */
export const SIZES = { flat: [206, 132, 96], usual: [172, 124, 108], tall: [146, 120, 120] } as const;
export type Size = keyof typeof SIZES;

/** The camera looks straight down from 30 cm above the belt, which moves half a metre a second. */
const HANGS = 300;
export const CAMERA: Camera = { width: 720, height: 300, fps: 60, away: HANGS, open: 1 / 2000 };
export const SPEED = 0.5;
/** In millimetres: from one picture to the next, from the middle of one box to the next one, and how far the first has to go. */
export const STEP = (SPEED * 1000) / CAMERA.fps;
export const PITCH = 270;
export const LEAD = 300;
/** This share of the seeds lies somewhere else after somebody has peeled off the tape and pressed it back. */
const DISTURBED = 0.18;

export type Packed = { seeds: Grain[]; sealed: Sealed };
/** What the camera sees after the belt has moved `s` millimetres. `says` comes in the picture that settled it: the key of a
 *  whole seal, what is wrong with it, or that the box has to pass once more. `phone` is there when a phone found the key. */
export type Look = {
  s: number; box: number; img: Gray; corners: Corners | null; dots: Dot[];
  says?: { key: Hex; phone?: true } | { why: Why } | "again";
  took?: number; // how long it took to read this picture, in milliseconds, if there was a seal in it
};

/** The packer scatters seeds and the phone learns them. If there are too few this time, it throws new ones. */
export function pack(r: Dice): Packed {
  for (;;) {
    const seeds = scatter(r, "mustard"), label = draw(seeds), session = new Session(null);
    for (const shot of sweep(r, 0.15, 60)) {
      const { sealed, step } = session.add(photograph(label, { ...shot, width: 480, height: 480 }, r));
      if (sealed) return { seeds, sealed };
      if (step === "stop") break;
    }
  }
}

/** The seal from straight above, as small as it stands in the list. */
export const portrait = (r: Dice, { seeds }: Packed): Gray =>
  photograph(draw(seeds), { ...pose(r, 0), width: 168, height: 168, lens: 3, fill: 0.84, tilt: 0, turn: 0, glare: 0, blur: 0.5, all: true }, r);

/** A person takes the box off the belt and moves a phone over its seal, from closer than the camera, and from more sides. */
export function byHand(r: Dice, label: Label, want: Want[]): { key: Hex; phone: true } | { why: Why } {
  const session = new Session(want);
  for (;;) for (const shot of sweep(r, 0.15, 60)) {
    const { step, sealed, why } = session.add(photograph(label, { ...shot, width: 480, height: 480 }, r));
    if (step === "done") return { key: sealed!.key, phone: true };
    if (step === "stop") return { why: why! };
  }
}

/** Runs the belt once. Somebody has opened the box at `opened` and closed it again. Nobody is blamed after one look: if the
 *  camera does not like what it sees, or is not sure, the belt runs back and it looks again. And if it still does not like
 *  the box, a person looks at it. `eye` reads the pictures of one look, and a test can have one that sees badly. */
export function* run(r: Dice, boxes: { size: Size; packed: Packed }[], opened: number, eye = (want: Want[]): Pick<Session, "add"> => new Session(want)): Generator<Look> {
  const show = hang(r, CAMERA, SPEED, 0.15);
  const half = (k: number) => SIZES[boxes[k]?.size ?? "usual"][0] / 2;
  let s = 0;
  for (const [k, { size, packed: { seeds, sealed } }] of boxes.entries()) {
    const label = draw(k === opened ? disturb(r, seeds, DISTURBED) : seeds);
    const want = [{ mark: sealed.mark, address: privateKeyToAccount(sealed.key).address }];
    const { whole, shot } = show({
      turn: 180 * Math.round(r()) + 8 * (r() - 0.5), away: HANGS - SIZES[size][2], side: 14 * (r() - 0.5),
      box: { long: half(k), wide: SIZES[size][1] / 2, ahead: k ? PITCH - half(k - 1) : 1e4, behind: k < boxes.length - 1 ? PITCH - half(k + 1) : 1e4 },
    });
    const here = LEAD + k * PITCH;
    let session = eye(want), looks = 1, sure = false;
    /** The second look starts from nothing, so that it does not repeat the mistakes of the first. */
    const again = () => { [session, looks] = [eye(want), 2]; return "again" as const; };
    const look = (): Look => {
      const x = s - here, img = photograph(label, shot(x), r), blank = { s, box: k, img, corners: null, dots: [] };
      if (Math.abs(x) > whole) return blank;
      const began = performance.now();
      const { step, sealed: read, corners, dots } = session.add(img);
      const took = performance.now() - began, seen = { ...blank, corners, dots, took };
      if (sure || (step !== "done" && step !== "stop")) return seen;
      if (step === "stop" && looks === 1) return { ...seen, says: again() };
      sure = true;
      return { ...seen, says: step === "done" ? { key: read!.key } : byHand(r, label, want) };
    };
    for (; s < here + whole && looks === 1; s += STEP) yield look();
    if (!sure) {
      if (looks === 1) yield { ...look(), says: again() };
      // It looks on the way back, and if that was too short, on the way forward too.
      for (const way of [-1, 1]) if (!sure) for (; way * (s - here) < whole; s += way * STEP) yield look();
    }
    if (!sure) {
      sure = true;
      yield { ...look(), says: byHand(r, label, want) };
    }
    const end = here + PITCH * (k < boxes.length - 1 ? 0.5 : 1);
    for (; s < end; s += STEP) yield look();
  }
}
