// Reads real seals from films, with the code that runs on the phones. Film the seal with a phone for about
// five seconds, from about 20 cm away, while you tilt the phone slowly. The first film is the packer's.
// Every other film is somebody who checks that seal later. Needs a Mac.
//
//   npm run film -- packed.mov later.mov photo.mov opened.mov
import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { privateKeyToAccount } from "viem/accounts";
import { findFrame, lensOf, Lens, type Gray } from "../../shared/seal/find.ts";
import { Session, type Sight, type Want } from "../../shared/seal/session.ts";

const TOOL = fileURLToPath(new URL("../../node_modules/.cache/film", import.meta.url));

function picturesIn(film: string): Gray[] {
  const raw = execFileSync(TOOL, [film], { maxBuffer: 1 << 30 });
  if (raw.length < 12) return [];
  const [width, height, size] = [0, 4, 8].map((at) => raw.readUInt32LE(at));
  const lens = (lensOf(width, height) * size) / Math.min(width, height);
  return Array.from({ length: Math.floor((raw.length - 12) / size ** 2) }, (_, k) => ({
    data: new Uint8Array(raw.subarray(12 + k * size ** 2, 12 + (k + 1) * size ** 2)), width: size, height: size, lens,
  }));
}

const SAYS = {
  whole: "whole", flat: "flat, so it is a photo", moved: "some seeds have moved", cut: "the label was cut", other: "another seal", few: "too few seeds, or too little light",
  look: "the square was never clear enough", near: "not sharp, the phone was too near", far: "not sharp, the phone was too far away",
  tilt: "the film ended too early", again: "the film ended too early",
};

/** What the phone says at the end of a film, and what it saw on the way. */
function look(film: string, want: Want[] | null): Sight | null {
  const session = new Session(want);
  const lens = new Lens();
  const blur: number[] = [];
  const pictures = picturesIn(film);
  let sight: Sight | null = null;
  let used = 0;
  let usual = 1;
  for (const img of pictures) {
    used++;
    const frame = findFrame(img);
    if (frame) {
      blur.push(frame.blur);
      lens.add(frame, img);
      usual = lens.of(img) / img.lens!;
    }
    sight = session.add(img);
    if (sight.step === "done" || sight.step === "stop") break;
  }
  blur.sort((a, b) => a - b);
  const end = !sight ? "there are no pictures in it" : sight.step === "done" ? SAYS.whole : SAYS[sight.why ?? sight.step as keyof typeof SAYS];
  console.log(`${basename(film).padEnd(24)} ${end}`);
  console.log(`${"".padEnd(24)} used ${used} of ${pictures.length} pictures, the square is in ${blur.length}; blur ${(blur[blur.length >> 1] ?? NaN).toFixed(2)} mm, lens ${usual.toFixed(2)} times the usual one, seeds ${sight?.mm?.toFixed(2) ?? "?"} mm high, ${sight?.dots.filter((d) => !d.ok).length ?? 0} spots changed`);
  return sight;
}

const [packed, ...later] = process.argv.slice(2);
if (!packed) {
  console.log("Name the films: npm run film -- packed.mov later.mov photo.mov");
  process.exit(1);
}
const sealed = look(packed, null)?.sealed;
if (!sealed) {
  console.log("The phone could not learn this seal, so there is nothing to compare the other films with.");
  process.exit(1);
}
const want: Want[] = [{ mark: sealed.mark, address: privateKeyToAccount(sealed.key).address }];
for (const film of later) look(film, want);
