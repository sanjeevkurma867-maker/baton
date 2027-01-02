// The evening at the loading dock, as the page plays it, with the real relay and contract. And the camera over the belt.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import type { Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import belts from "../docs/belt.json" with { type: "json" };
import { table } from "../scripts/belt-table.ts";
import { calls, rupees } from "../shared/protocol.ts";
import { dice } from "../shared/seal/draw.ts";
import { Session, type Sight } from "../shared/seal/session.ts";
import { COMPLAINTS } from "../web/src/links.ts";
import { LEAD, pack, PITCH, run, STEP, type Look } from "../web/src/warehouse/belt.ts";
import { costs, GAS, SEALING } from "../web/src/warehouse/numbers.ts";
import { GOODS, LOST, OPENED, Shift } from "../web/src/warehouse/shift.ts";
import { setup } from "./setup.ts";

let env: Awaited<ReturnType<typeof setup>>;
before(async () => { env = await setup(8631); });
after(() => env.stop());

test("six parcels leave the warehouse with two scanners, and each loss is paid by whoever signed last", { timeout: 60_000 }, async () => {
  const shift = new Shift(env.net, env.chain, env.relay);
  const keys = GOODS.map(generatePrivateKey);
  await shift.begin(keys);
  assert.ok(shift.txs[0].gas < 2_000_000n, `it used ${shift.txs[0].gas} gas`);

  for (const n of GOODS.keys()) if (n !== OPENED) await shift.take(n, keys[n]);
  assert.equal(shift.txs.length, 1, "no handover needs the blockchain");
  assert.deepEqual(shift.parcels.map((p) => p.receipts.length), GOODS.map((_, n) => (n === OPENED ? 1 : 2)));
  for (const { receipts } of shift.parcels) for (const { h } of receipts) {
    const names = Object.values(shift.scanners).map((s) => s.address);
    assert.ok(!names.includes(h.from) && !names.includes(h.to), "a receipt names companies, and not their scanners");
  }

  await shift.stop();
  await shift.ask(LOST, OPENED);
  assert.equal((await shift.holder(LOST)).who, "courier", "what a scanner signed before it was stopped still counts");
  assert.equal((await shift.holder(OPENED)).who, "warehouse", "the camera refused this box, so the warehouse never got rid of it");
  assert.equal(await shift.cheat(OPENED), "The receiver did not sign this.");

  await shift.settle(LOST, OPENED);
  const bond = rupees(50_000);
  assert.deepEqual(await shift.money(), {
    seller: GOODS[LOST].price + GOODS[OPENED].price, warehouse: bond - GOODS[OPENED].price, courier: bond - GOODS[LOST].price,
  });
  assert.equal(shift.txs.length, 4);
});

test("a seal that the camera did not read cannot sign, and neither can a scanner that no company has named", { timeout: 60_000 }, async () => {
  const shift = new Shift(env.net, env.chain, env.relay);
  const keys = GOODS.map(generatePrivateKey);
  await shift.begin(keys);
  await shift.take(0, generatePrivateKey());
  const { terms, receipts } = shift.parcels[0];
  await env.chain.until(terms.deliverBy + 1);
  await env.chain.receipt(await env.relay([calls.openCase(env.net, terms)]));
  assert.equal(await env.chain.refusal(calls.pass(env.net, terms, receipts)), "The seal on the box did not sign this.");

  const other = new Shift(env.net, env.chain, env.relay);
  await other.begin(keys);
  Object.assign(other.scanners, { courier: privateKeyToAccount(generatePrivateKey()) });
  await other.take(0, keys[0]);
  await env.chain.until(other.parcels[0].terms.deliverBy + 1);
  await env.chain.receipt(await env.relay([calls.openCase(env.net, other.parcels[0].terms)]));
  assert.equal(await env.chain.refusal(calls.pass(env.net, other.parcels[0].terms, other.parcels[0].receipts)), "The receiver did not sign this.");
});

test("the camera over the belt reads every whole seal, and refuses the opened box after a second look", { timeout: 120_000 }, () => {
  const r = dice(77), boxes = GOODS.map(({ size }) => ({ size, packed: pack(r) }));
  const keys = boxes.map(({ packed }) => packed.sealed.key);
  assert.equal(new Set(keys).size, GOODS.length, "every seal has a key of its own");
  const answers: [number, Hex | string][] = [], seen: Omit<Look, "img">[] = [];
  for (const { img, ...look } of run(r, boxes, OPENED)) {
    assert.equal(img.data.length, img.width * img.height);
    if (look.says) answers.push([look.box, look.says === "again" ? "again" : "key" in look.says ? look.says.key : "no"]);
    seen.push(look);
  }
  assert.deepEqual(answers.filter(([, says]) => says !== "again"), keys.map((key, n) => [n, n === OPENED ? "no" : key]));
  assert.ok(answers.some(([n, says]) => n === OPENED && says === "again"), "nobody is blamed after one look");
  for (const [k, { s }] of seen.entries()) assert.ok(!k || Math.abs(s - seen[k - 1].s) <= STEP + 1e-6, "the belt never jumps");
  assert.ok(seen.at(-1)!.s >= LEAD + (GOODS.length - 1) * PITCH + PITCH - 2 * STEP, "the last box gets away from under the camera");
});

test("a box that the camera doubts twice is not lost: a person holds a phone over it", { timeout: 120_000 }, () => {
  const r = dice(78), box = { size: "usual" as const, packed: pack(r) }, { key } = box.packed.sealed;
  const sight: Sight = { step: "tilt", done: 0, corners: null, dots: [], mm: null };
  /** What happens to the box if the camera's looks at it go like this. "real" is a real look. */
  const after = (opened: number, ...looks: ("unsure" | "wrong" | "real")[]) => {
    const said: string[] = [];
    for (const { says } of run(r, [box], opened, (want) => {
      const how = looks.shift();
      return how === "real" ? new Session(want) : { add: () => ({ ...sight, step: how === "wrong" ? "stop" : "tilt", why: "moved" }) };
    })) if (says) said.push(says === "again" ? says : !("key" in says) ? "refused" : says.key !== key ? "another key" : says.phone ? "whole, says a phone" : "whole");
    assert.equal(looks.length, 0, "every look was used");
    return said;
  };
  for (const first of ["unsure", "wrong"] as const) {
    assert.deepEqual(after(-1, first, "real"), ["again", "whole"]);
    for (const second of ["unsure", "wrong"] as const) assert.deepEqual(after(-1, first, second), ["again", "whole, says a phone"]);
  }
  assert.deepEqual(after(0, "unsure", "wrong"), ["again", "refused"], "the phone does not let an opened box through");
});

test("the README says what was measured on the belt, what a parcel costs, and what people complained about", () => {
  const readme = readFileSync("README.md", "utf8"), says = (words: string) => assert.ok(readme.includes(words), `the README does not say "${words}"`);
  says(["<!-- belt:start -->", ...table(belts), "<!-- belt:end -->"].join("\n"));
  const { bonds, all, pays } = costs(800, 3, 12);
  for (const n of [bonds, SEALING, GAS]) says(`| ₹${n.toFixed(2)} |`);
  says(`| **₹${all.toFixed(2)}** |`);
  says(`one loss in ${pays} parcels`);
  says(`[${COMPLAINTS.all.toLocaleString("en-IN")} complaints about online shopping](${COMPLAINTS.source})`);
  for (const n of [COMPLAINTS.never, COMPLAINTS.wrong, COMPLAINTS.refund]) says(n.toLocaleString("en-IN"));
  says(`That is ${Math.round((COMPLAINTS.never + COMPLAINTS.wrong) / 365)} a day`);
});
