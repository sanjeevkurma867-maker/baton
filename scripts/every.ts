// Plays every possible dispute, one honest person against everybody else, and saves how much was tried.
//   npm run every
// `npm run test:contracts` plays a shorter version of the same thing. See contracts/test/Every.t.sol.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fill, show } from "./fill.ts";

const began = Date.now();
const run = spawnSync("node_modules/.bin/forge", ["test", "--match-contract", "EveryTest", "-vv"], {
  env: { ...process.env, EVERY: "1" }, encoding: "utf8", maxBuffer: 1 << 26,
});
if (run.status !== 0) {
  console.error(run.stdout, run.stderr);
  process.exit(1);
}

const cases = [...run.stdout.matchAll(/^\s*every (\d) (paid|cash) (.+?) (\d+) (\d+) (\d+) (\d+) (\d+)$/gm)]
  .map(([, carriers, pay, honest, handovers, positions, moves, endings, fee]) => ({
    carriers: +carriers, pay, honest, handovers: +handovers, positions: +positions, moves: +moves, endings: +endings, fee: +fee,
  }))
  .sort((a, b) => a.carriers - b.carriers || b.pay.localeCompare(a.pay) || b.positions - a.positions);
const sum = (of: "positions" | "moves" | "endings" | "fee") => cases.reduce((n, c) => n + c[of], 0);
const all = { cases: cases.length, positions: sum("positions"), moves: sum("moves"), endings: sum("endings"), fee: sum("fee") };
if (cases.length !== 26) throw new Error(`26 cases expected, not ${cases.length}`);

console.table(cases);
console.log(all, `${Math.round((Date.now() - began) / 1000)} seconds`);
writeFileSync(new URL("../docs/every.json", import.meta.url), `${JSON.stringify({ ...all, longest: 4 }, null, 2)}\n`);

// The run above fails if an honest person ever loses the item or its price, so that number is always zero here.
fill("README.md", "every", [
  "| One honest person against everybody else | |", "|---|---:|",
  `| Situations | ${show(all.positions)} |`,
  `| Moves tried in them | ${show(all.moves)} |`,
  `| Endings | ${show(all.endings)} |`,
  "| Endings where the honest person lost the item or its price | **0** |",
  `| Endings where they lost the ₹500 for the reviewers, because the liar had no money here | ${show(all.fee)} |`,
]);
const routes = new Map<string, number[]>();
for (const c of cases) {
  const route = `${c.carriers} | ${c.pay === "cash" ? "In cash at the door" : "In advance"} | ${c.handovers}`;
  const [positions, moves] = routes.get(route) ?? [0, 0];
  routes.set(route, [positions + c.positions, moves + c.moves]);
}
fill("docs/SECURITY.md", "every", [
  "| Carriers on the route | The buyer pays | Times the box goes to or from the honest person, at most | Situations | Moves tried |",
  "|---:|---|---:|---:|---:|",
  ...[...routes].map(([route, much]) => `| ${route} | ${much.map(show).join(" | ")} |`),
  `| **All** | | | **${show(all.positions)}** | **${show(all.moves)}** |`,
]);
