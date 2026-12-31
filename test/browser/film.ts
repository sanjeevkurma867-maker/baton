// Turns drawn pictures of a seal into a film, for Chrome's pretend camera.
import { closeSync, openSync, writeSync } from "node:fs";
import { photograph, sweep, type Label } from "../../shared/seal/draw.ts";

/** A phone rocking over a seal for a few seconds. The last picture leads back to the first. `all` is for people
 *  to look at: it draws the table around the label too, and gives the paper a little colour. */
export function filmOf(label: Label, path: string, roll: () => number, { pictures = 36, width = 1280, height = 720, all = false } = {}) {
  const out = openSync(path, "w");
  writeSync(out, `YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`);
  const plain = Buffer.alloc((width * height) / 2, 128);
  for (const shot of sweep(roll, 0.15, pictures)) {
    const { data } = photograph(label, { ...shot, width, height, all }, roll);
    writeSync(out, "FRAME\n");
    writeSync(out, data as Uint8Array);
    if (all) {
      const half = plain.length / 2;
      for (let i = 0; i < half; i++) {
        const light = data[(Math.floor(i / (width / 2)) * width + (i % (width / 2))) * 2];
        plain[i] = 128 - light * 0.05;
        plain[half + i] = 128 + light * 0.036;
      }
    }
    writeSync(out, plain);
  }
  closeSync(out);
}
