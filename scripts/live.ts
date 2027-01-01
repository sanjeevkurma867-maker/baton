// Plays every story on the public test network, in a real browser and with real clicks, and keeps the proof: how each
// one ended, and the transactions that anybody can open. Meanwhile the pages of four phones take one order to the door and
// back, and six parcels run over the belt of a warehouse.
//
//   npm run live                          the site on this computer, on the network named in .env
//   npm run live -- https://…             the site that is online
//   npm run live -- check https://…       one story and nothing written down. Do this before you show it to anybody
//   npm run live -- honest phones belt    only these, and the others stay as they were
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, formatEther, http, type Hex } from "viem";
import type { Net } from "../shared/protocol.ts";
import { launch, type Browser } from "../test/browser/browser.ts";
import { Page } from "../test/browser/chrome.ts";
import { pause, roundTrip, sit } from "../test/browser/hands.ts";
import { stories, type Story } from "../web/src/story/stories.ts";
import { fill, show } from "./fill.ts";

const words = process.argv.slice(2);
const check = words.includes("check");
let url = words.find((w) => w.startsWith("http"))?.replace(/\/+$/, "") ?? "";
if (!url) {
  process.env.PORT ??= "4790";
  await import("../server/index.ts");
  url = `http://localhost:${process.env.PORT}`;
}

type Tx = { what: string; hash: Hex };
type Played = { id: string; title: string; end: string; seconds: number; case: string; txs: Tx[] };
/** What docs/live.json holds. */
export type Found = {
  network: string; chainId: number; baton: string; explorer: string | null; played: string; transactions: number; gas: number;
  eth: string; stories: Played[]; more: Played[];
};

const net = await (await fetch(`${url}/api/config`)).json() as Net;
if (net.chainId === 31337) throw new Error("This site runs on a private chain, so nobody else could open the transactions.");
const client = createPublicClient({ transport: http(net.rpcUrl) });
const relay = async () => await (await fetch(`${url}/api/health`)).json() as { relayer: Hex; balanceWei: string };
const before = await relay();
console.log(`${url} on ${net.name}, and ${formatEther(BigInt(before.balanceWei))} test ETH pays for it`);

Page.patience = 60; // a public network has slow moments

/** Everything a page says about its transactions. */
const TXS = `[...document.querySelectorAll('a[href*="/tx/"]')].map((a) => ({ what: a.innerText.trim(), hash: a.href.split("/tx/")[1] }))`;
/** One story from its first click to its end. */
async function play(chrome: Browser, { id, who, wide, trick }: Story): Promise<Played> {
  const title = who === "nobody" || wide ? trick : `The ${who} ${trick[0].toLowerCase()}${trick.slice(1)}`;
  const page = await chrome.device(`${url}/#/play/${id}`);
  const began = Date.now();
  for (const end = began + 300_000; ; await pause(150)) {
    const at = await page.run<"over" | "failed" | "pressed" | "busy">(`(() => {
      if (document.querySelector(".stage .end")) return "over";
      if (document.querySelector(".stage .sad")) return "failed";
      const next = document.querySelector(".stage .onward .go:not(:disabled)");
      next?.click();
      return next ? "pressed" : "busy";
    })()`);
    if (at === "over") break;
    if (at === "failed" || Date.now() > end) throw new Error(`${title}: ${(await page.run<string>(`document.querySelector(".stage .label").innerText`))}`);
  }
  if (page.errors.length) throw new Error(`${title}: ${page.errors.join("\n")}`);
  const [end, link, txs] = await page.run<[string, string, Tx[]]>(
    `[document.querySelector(".stage .label h2").innerText, document.querySelector('.stage a[href^="#/case/"]').getAttribute("href"), ${TXS}]`);
  const seconds = Math.round((Date.now() - began) / 1000);
  console.log(`  ${title.padEnd(52)} ${end.padEnd(44)} ${String(seconds).padStart(3)} s, ${txs.length} transactions`);
  return { id, title, end, seconds, case: link, txs };
}

/** The pages of four phones, each with a fingerprint reader that we pretend, take one order to the door and back. */
async function phones(chrome: Browser): Promise<Played> {
  const began = Date.now();
  const t = await sit(chrome, url, { langs: { warehouse: "hi", courier: "te" }, fingers: ["seller", "warehouse", "courier", "buyer"] });
  await roundTrip(t);
  const seconds = Math.round((Date.now() - began) / 1000);
  await t.desk.see("The item went back to the seller");
  const [link, txs] = await Promise.all([t.buyer.page.run<string>("location.hash"), t.desk.run<Tx[]>(TXS)]);
  for (const p of [t.desk, t.seller.page, t.warehouse.page, t.courier.page, t.buyer.page]) if (p.errors.length) throw new Error(p.errors.join("\n"));
  console.log(`  Four phone pages, to the door and back: ${seconds} s, ${txs.length} transactions`);
  return { id: "phones", title: "Cash at the door, and the buyer sends it back", end: "The item went back to the seller", seconds, case: link, txs };
}

/** Six parcels run over the belt. One box has been opened, one scanner is stolen, and two parcels get lost. */
async function belt(chrome: Browser): Promise<Played> {
  const began = Date.now();
  const page = await chrome.device(`${url}/#/warehouse`);
  const end = "Each loss was paid by whoever signed last";
  for (const [press, see] of [
    ["Start the belt", "Five boxes left, and one stayed"],
    ["A thief takes the courier's scanner", "One signature stops the stolen scanner"],
    ["Two parcels never arrive", "The receipts say who had them last"],
    ["Sign with the stolen scanner", "The contract refuses the stolen scanner"],
    ["Let the time run out", end],
  ]) {
    await page.press(press);
    await page.see(see, 180);
  }
  const seconds = Math.round((Date.now() - began) / 1000);
  if (page.errors.length) throw new Error(page.errors.join("\n"));
  const [link, txs] = await page.run<[string, Tx[]]>(`[document.querySelector('.dock a[href^="#/case/"]').getAttribute("href"), ${TXS}]`);
  console.log(`  Six parcels on the belt of a warehouse: ${seconds} s, ${txs.length} transactions`);
  return { id: "belt", title: "Six parcels on a belt, and two of them get lost", end, seconds, case: link, txs };
}
const MORE = { phones, belt };

const chrome = await launch();
try {
  if (check) {
    await play(chrome, stories.find((s) => s.id === "courier-steals")!);
    const now = await relay();
    const cost = BigInt(before.balanceWei) - BigInt(now.balanceWei);
    console.log(`It works. The relay can pay for about ${cost > 0n ? show(Number(BigInt(now.balanceWei) / cost)) : "many"} more stories.`);
  } else {
    const FILE = new URL("../docs/live.json", import.meta.url);
    const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) as Found : null;
    const named = (id: string) => words.includes(id);
    const some = old?.baton === net.baton && [...Object.keys(MORE), ...stories.map((s) => s.id)].some(named);
    const again = (id: string, run: () => Promise<Played>) => {
      const before = some && !named(id) && [...old.stories, ...old.more].find((o) => o.id === id);
      return before ? Promise.resolve(before) : run();
    };
    // All at the same time, as if eighteen people were on the site.
    const games = stories.map((s) => again(s.id, () => play(chrome, s)));
    const others = Object.entries(MORE).map(([id, run]) => again(id, () => run(chrome)));
    const wrong = (await Promise.allSettled([...games, ...others])).flatMap((r) => (r.status === "rejected" ? [`  ✖ ${(r.reason as Error).message}`] : []));
    if (wrong.length) throw new Error(`${wrong.length} went wrong.\n${wrong.join("\n")}`);
    const [played, more] = [await Promise.all(games), await Promise.all(others)];
    const every = [...played, ...more];
    const all = every.flatMap((p) => p.txs.map((x) => x.hash));
    if (every.some((p) => !p.txs.length)) throw new Error("A page did not show its transactions.");
    const receipts = await Promise.all(all.map((hash) => client.getTransactionReceipt({ hash })));
    if (receipts.some((r) => r.status !== "success")) throw new Error("One of the transactions failed.");
    const fees = receipts.reduce((sum, r) => sum + r.gasUsed * r.effectiveGasPrice + BigInt((r as { l1Fee?: Hex }).l1Fee ?? 0), 0n);
    const found: Found = {
      network: net.name, chainId: net.chainId, baton: net.baton, explorer: net.explorer, played: new Date().toISOString().slice(0, 10),
      transactions: all.length, gas: Number(receipts.reduce((sum, r) => sum + r.gasUsed, 0n)), eth: formatEther(fees), stories: played, more,
    };
    writeFileSync(FILE, `${JSON.stringify(found, null, 2)}\n`);
    const day = new Date(found.played).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); // as on the explorer
    const link = (x: Tx, i: number) => `[${i + 1}](${net.explorer}/tx/${x.hash})`;
    const line = ({ title, end, txs }: Played) => `| ${title} | ${end} | ${txs.map(link).join(" ")} |`;
    fill("README.md", "live", [
      `**All thirteen stories have been played on ${net.name}**${url.startsWith("https") ? ` through the [live site](${url})` : ""}, on ${day}, in a real browser, with real clicks, and all of them at the same time.`,
      "Meanwhile the pages of four phones took one order to the door and back, and six parcels ran over the belt of the warehouse page. The computer pressed the buttons and pretended the fingerprints, and everything after that was real:",
      `${all.length} transactions, and together they cost ${Number(formatEther(fees)).toFixed(6)} test ETH. \`npm run live\` plays them again.`,
      "", "<details><summary><b>Open any of the transactions</b></summary>", "",
      "| Who cheats | How it ended | Transactions |", "|---|---|---|",
      ...every.map(line),
      "", "</details>",
    ]);
    console.log(`${all.length} transactions for ${formatEther(fees)} test ETH. Wrote docs/live.json and README.md.`);
  }
} finally {
  chrome.stop();
}
process.exit(0);
