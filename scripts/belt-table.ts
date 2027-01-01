// The belt's table in the README. A test compares it with what was measured.
import { fakes, hourly, type Belt } from "../web/src/warehouse/numbers.ts";

export const table = (belts: Belt[]) => [
  "| Camera over the belt | Speed | Boxes an hour | Whole seals that passed | Others that passed | Time to read |",
  "|---|---:|---:|---:|---:|---:|",
  ...belts.map((b) => {
    const bad = fakes(b);
    return `| ${b.camera} | ${b.speed.toFixed(1)} m/s | ${hourly(b.speed).toLocaleString("en-US")} | ${b.passed.whole} of ${b.seals} | ${bad.passed} of ${bad.shown} | ${b.seconds.toFixed(2)} s |`;
  }),
];
