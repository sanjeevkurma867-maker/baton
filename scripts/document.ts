// Writes docs/Baton.pdf: the problem, the solution and the architecture on a few pages, for people who want a document
// and not a repository. Addresses, prices and transactions come from the files that the other scripts write, the
// address of the live site from the README, and the video from the site, so nothing in it is copied by hand.
//
//   npm run document
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Net } from "../shared/protocol.ts";
import { launch } from "../test/browser/browser.ts";
import { CODE, COMPLAINTS, VIDEO } from "../web/src/links.ts";
import { costs, fakes, GAS, hourly, SEALING, type Belt } from "../web/src/warehouse/numbers.ts";
import { show } from "./fill.ts";
import type { Found } from "./live.ts";

const here = (path: string) => new URL(`../${path}`, import.meta.url);
const read = (path: string) => readFileSync(here(path), "utf8");
const data = (path: string, type: string) => `data:${type};base64,${readFileSync(here(path)).toString("base64")}`;
const picture = (name: string) => data(`docs/images/${name}.jpg`, "image/jpeg");

const readme = read("README.md");
const link = (name: string) => new RegExp(`^\\*\\*${name}:\\*\\* (https://\\S+)`, "m").exec(readme)?.[1];
const { net } = JSON.parse(read("deployments/base-sepolia.json")) as { net: Net };
const live = JSON.parse(read("docs/live.json")) as Found;
const gas = JSON.parse(read("docs/gas.json")) as Record<string, number>;
const every = JSON.parse(read("docs/every.json")) as { positions: number; moves: number };
const belts = JSON.parse(read("docs/belt.json")) as Belt[];

const a = (url: string, words = url.replace(/^https:\/\//, "").replace(/\/$/, "")) => `<a href="${url}">${words}</a>`;
const contract = (at: string) => a(`${net.explorer}/address/${at}#code`, at);
const table = (head: string[], rows: string[][], name = "") => `<table class="${name}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
  <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const honest = gas["Buyer pays into the contract"] + gas["Buyer's signature is recorded"] + gas["Final payout after the return window"];
/** An ₹800 parcel that is on the road for three days, with money at 12% a year. */
const parcel = costs(800, 3, 12);
const rupees = (n: number) => `₹${n.toFixed(2)}`;
const indian = (n: number) => n.toLocaleString("en-IN");
const sum = (all: number[]) => all.reduce((x, y) => x + y, 0);
const million = (n: number) => `${(Math.floor(n / 100_000) / 10).toFixed(1)} million`;

const pages = [
  // ───────────────────────────── In short ───────────────
  `<div class="field cover">
    <p class="brand"><img src="${data("web/public/icon.svg", "image/svg+xml")}" alt="">Baton</p>
    <h1>Who swapped<br>the phone?</h1>
    <p class="lead">When a parcel goes wrong, the company that runs the warehouse usually decides who pays. Baton gives that job to a smart contract.</p>
    <p class="for">Project documentation<br>Blockchain Hackathon at Elan, IIT Hyderabad<br>Track 3, Returns and Disputes</p>
    <img class="parcel" src="${data("web/public/art/parcel-brick-torn.webp", "image/webp")}" alt="An open parcel with a brick in it and a torn seal">
  </div>
  <h2>In short</h2>
  <div class="two">
    <p>A phone is sold, a brick arrives, and four people have touched the box. One of them, the company that runs the warehouse, also keeps the records, holds the money and judges the claim.</p>
    <p>Baton replaces that judge with one rule. Each time the box changes hands, the seal on the box and two people sign a receipt. If the parcel is lost or swapped, the contract asks each of them for the next receipt. Whoever has none pays, from money they locked before the parcel left the shop.</p>
  </div>
  <p class="rule">You are responsible for a parcel until you show that the next person signed for it in good condition.</p>
  <dl class="facts">
    <div><dt>${live.stories.length} of ${live.stories.length}</dt><dd>stories played on ${live.network}. With a belt and four phones, that made ${live.transactions} real transactions</dd></div>
    <div><dt>${million(every.moves)}</dt><dd>moves tried against one honest person, who never lost the item or its price</dd></div>
    <div><dt>About 30 paise</dt><dd>is what the network charges for an honest order on Base</dd></div>
    <div><dt>Nobody</dt><dd>owns the contract, can pause it, or can change it</dd></div>
  </dl>
  <dl class="links">
    ${[["Live site", link("Live site")], ["Video", VIDEO], ["Code", CODE], ["Contract", `${net.explorer}/address/${net.baton}#code`]]
      .filter(([, url]) => url).map(([name, url]) => `<div><dt>${name}</dt><dd>${a(url!)}</dd></div>`).join("")}
  </dl>`,

  // ───────────────────────────── The problem ───────────────
  `<h2>The problem</h2>
  <p class="wide">A seller sends stock to someone else's warehouse. From then on, other people hold the goods, and one company runs the warehouse, keeps the records, holds the money and judges the claim.</p>
  <p class="wide"><b>It happens every day.</b> In 2025 India's National Consumer Helpline received these complaints about online shopping (${a(COMPLAINTS.source, "answer in the Lok Sabha")}). It is only one of the places where people can complain.</p>
  <dl class="facts asked">
    <div><dt>${indian(COMPLAINTS.never)}</dt><dd>said that it never came</dd></div>
    <div><dt>${indian(COMPLAINTS.wrong)}</dt><dd>got the wrong product</dd></div>
    <div><dt>${indian(COMPLAINTS.refund)}</dt><dd>got no refund or replacement</dd></div>
    <div><dt>${indian(COMPLAINTS.all)}</dt><dd>complaints in all</dd></div>
  </dl>
  <div class="cards three">
    <div><h3>A bedsheet goes out, soap comes back</h3><p>Meesho describes this on ${a("https://www.meesho.io/blog/when-the-wrong-thing-comes-back-how-meesho-stopped-putting-the-burden-on-sellers", "its own blog")}. The seller had to film the unboxing and claim within 7 days, and the money was stuck for about 15 days.</p></div>
    <div><h3>Four phones, handed back as undelivered</h3><p>A police complaint in Ahmedabad, ${a("https://deshgujarat.com/2026/11/23/mobile-phone-parcels-stolen-swapped-with-cardboard-rolls-delivery-boy-booked-in-ahmedabad/", "reported in November 2026")}, says a delivery worker had put other things into the boxes. The phones were worth ₹3.9 lakh.</p></div>
    <div><h3>A laptop arrives as soap</h3><p>The buyer had to give the delivery code before opening the box. Flipkart agreed to a refund ${a("https://www.businesstoday.in/technology/story/student-orders-laptop-from-flipkart-but-gets-soap-delivered-company-responds-348399-2022-09-28", "after the story was online")}, in 2022.</p></div>
  </div>
  <p class="wide">Platforms are working on this. Meesho now photographs returns at every step. But everybody has to take the platform's word for it, and when its own warehouse loses a parcel, it judges itself.</p>
  <p class="wide one"><b>The untapped opportunity:</b> we did not find a service that settles these cases without one of the parties controlling it.</p>

  <h2>Why a normal website cannot solve it</h2>
  <p class="wide">The seller fears that the warehouse loses a return and then rules on its own claim. The warehouse and the courier fear being charged for a swap that somebody else made. The buyer fears a brick, and the seller fears a buyer who says there was one. <b>Each of them is a party, so none of them can keep the database without judging its own case.</b></p>
  <p class="wide">A database could store the receipts just as well, and Baton does not even put most of them on the chain. But four things would depend on whoever runs it:</p>
  <div class="cards two">
    <div><h3>The money</h3><p>Whoever holds it is the judge, whatever the records say. The contract has no owner, no pause button and no upgrade.</p></div>
    <div><h3>The clock</h3><p>“Nobody showed a receipt” proves something only if everyone looks in the same place, by the same clock, and nobody can delay or drop an answer.</p></div>
    <div><h3>The bonds</h3><p>The full price is locked before the box moves. An operator could quietly unlock it for a partner, and the contract cannot.</p></div>
    <div><h3>The deal</h3><p>The order number is the fingerprint of the terms, and the money waits under that number. Change one letter and it is a different order, with no money.</p></div>
  </div>
  <p class="note"><b>What the blockchain cannot do:</b> look inside a box. People and seals do that, and people pay for a lie.</p>`,

  // ───────────────────────────── The solution ───────────────
  `<h2>The solution</h2>
  ${table(["Step", "What happens", "On the chain?"], [
    ["Agree", "The seller, the warehouse and the courier sign the same terms: price, weight, route, deadlines, the seal and three reviewers", "No"],
    ["Pay", "One signature of the buyer accepts those exact terms and pays, or promises cash at the door. The full price is locked in each carrier's bond", "<b>Yes</b>"],
    ["Hand over", "The seal signs that it was there. Then the receiver and the giver sign what they saw", "No"],
    ["Deliver", "The buyer signs. If a funder has offered, the seller is paid at that moment", "<b>Yes</b>"],
    ["Return", "The courier opens the box, checks the item, closes it with a new seal and signs. The buyer is refunded at the door", "<b>Yes</b>"],
    ["Dispute", "The contract asks who has the parcel. Each holder shows the receipt that passes it on. Whoever has none pays", "<b>Yes</b>"],
  ], "steps")}
  <h3 class="gap">Who pays when something goes wrong</h3>
  ${table(["What happened", "What the receipts show", "Who pays"], [
    ["The box never arrives", "The last signature shows who had it", "That carrier, from its bond"],
    ["Someone opens it on the way", "The next phone sees that the seeds have moved, so nobody signs for the box", "Whoever has it"],
    ["The seal is whole, but the item is wrong", "The buyer and the courier both sign for what they saw", "The seller, who closed the box"],
    ["The buyer says it never came", "The buyer's own signature", "Nobody. The seller keeps the money"],
    ["The courier keeps the buyer's cash", "The courier signed for the notes", "The courier. The same amount left its bond at that moment"],
    ["The buyer returns a brick", "The courier looks first and does not sign", "The buyer, who gets no refund"],
    ["Nobody takes the box", "It goes back, signed for at every step", "Nobody"],
    ["The buyer opened it alone and says it is wrong", "Nothing, because only one person saw it", "Three reviewers decide"],
  ])}
  <h3 class="gap">Two trade-offs that cannot be designed away</h3>
  <div class="cards two">
    <div><h3>Paying the seller at once, while the buyer can still return the item</h3><p>The same money cannot do both. So the buyer's payment stays in the contract until the return window ends, and somebody else, a funder, pays the seller at delivery for a discount of 2%. If the item comes back, the seller's bond repays the funder.</p></div>
    <div><h3>Somebody has to be the judge in the end</h3><p>Three reviewers are, but only when no signature can settle a case. Everyone accepts the same three before any money moves. Two must agree. Every other case follows a rule that everyone signed in advance.</p></div>
  </div>`,

  // ───────────────────────────── The seal ───────────────
  `<h2>How the box is tied to its record</h2>
  <div class="beside">
    <div>
      <p><b>The seal is a pinch of mustard seeds.</b> The seller scatters them in a printed square right across the opening and puts clear tape on top. Nobody can lay them the same way twice, and opening the box moves them. The phone turns the way they fell into a signing key, and the address of that key is part of the terms. The seeds cost a few paise, and there is no chip.</p>
      <p>A contract cannot see a parcel, so a fact about the real world has to come in from outside. That is usually one company's scanner. <b>Baton's oracle is the box itself and two people who want opposite things,</b> and each of them pays for a lie.</p>
      ${table(["Who vouches", "What happens if they lie or fail"], [
        ["<b>The seal</b><br>“This is the box that was packed, and I was here”", "If somebody opened the box, the seeds have moved, and the next phone sees which ones. A photo has the right pattern, but it is flat, and the phone sees that too"],
        ["<b>The person taking the box</b><br>The seal, the weight, and the item if they opened it", "They have just taken responsibility for a bad box, and it costs them the full price. So they have every reason to look"],
        ["<b>The person giving the box</b><br>That they handed over that box", "They cannot do it alone. Without the other signature they are still responsible"],
        ["<b>Three reviewers</b><br>Cases that no signature can settle", "Everyone accepted them before money moved, and two must agree"],
      ])}
    </div>
    <figure><img src="${picture("seal")}" alt="A phone in Telugu checks a seal of mustard seeds"><figcaption>The warehouse's phone checks the seal, here in Telugu.</figcaption></figure>
  </div>
  <p class="wide gap">Anyone who has seen a seal can make its key again, and we say that openly. The key says <i>which</i> box this is. Whether the seal is still whole is a question for the phone of the person taking the box, because that person pays if it is not.</p>
  <figure class="strip"><img src="${picture("light")}" alt="One seal in six kinds of light"><figcaption>A computer made these pictures. It follows every ray of light from the lamp through the tape to the seeds and back. All 48 whole seals were accepted. All 48 photos and all 48 seals that were cut and joined 0.2 mm off were refused, and so were 46 of 48 in which one seed in twenty had moved. These numbers do not cover real seeds and real phones yet.</figcaption></figure>`,

  // ───────────────────────────── The warehouse ───────────────
  `<div class="field band">
    <div><h2>It keeps up with a conveyor belt</h2><p>Nobody in a warehouse has time to take out a phone for every box. So a camera over the belt reads each seal while the box moves past, and the scanners of both companies sign. The blockchain hears nothing of it.</p></div>
    <img src="${data("web/public/art/belt.webp", "image/webp")}" alt="Sealed boxes on a conveyor belt, and a camera above them">
  </div>
  <div class="beside even">
    <figure><img src="${picture("warehouse")}" alt="The page Warehouse while the belt runs"><figcaption>The page ${a(`${link("Live site")}/#/warehouse`, "Warehouse")}. The visitor's own browser reads the seals.</figcaption></figure>
    <div>
      <h3>Six boxes, one thief, two losses</h3>
      <ol class="flow">
        <li><b>Box 3 has been opened in the warehouse.</b> Some of its seeds have moved, so the courier's scanner does not sign, and the warehouse still answers for it.</li>
        <li><b>A scanner is stolen.</b> One signature of the company stops it. The contract believes nothing that it signs from then on, and what it signed before still counts.</li>
        <li><b>Two parcels never arrive.</b> The receipts show who had each of them last. That company's bond pays the seller, and nobody had to accept a claim.</li>
      </ol>
    </div>
  </div>
  <h3 class="gap">How fast it can run</h3>
  ${table(["Camera over the belt", "Speed", "Boxes an hour", "Whole seals that passed", "Others that passed", "Time to read"], belts.map((b) =>
    [b.camera, `${b.speed.toFixed(1)} m/s`, show(hourly(b.speed)), `${b.passed.whole} of ${b.seals}`, `${fakes(b).passed} of ${fakes(b).shown}`, `${b.seconds.toFixed(2)} s`]))}
  <p class="small">The ${sum(belts.map((b) => fakes(b).shown))} others were photos, seals with one seed in ten moved, seals cut and joined 0.4 mm off, and seals of other boxes. A computer drew all these pictures, with the blur, the shine and the noise of a camera. It still has to be tried in a real warehouse.</p>
  <div class="beside even pays">
    <div>
      <h3>What a warehouse would pay</h3>
      ${table(["An ₹800 parcel, three days on the road", ""], [
        ["Rent for two bonds, at 12% a year", rupees(parcel.bonds)], ["Label, tape and seeds (our guess)", rupees(SEALING)], ["Gas for the order, on 30 December 2026", rupees(GAS)], ["<b>Together</b>", `<b>${rupees(parcel.all)}</b>`],
      ], "sum")}
      <p class="note">It pays for itself if it prevents <b>one loss in ${parcel.pays} parcels</b>.</p>
    </div>
    <div>
      <h3>What changes in the building</h3>
      <ul class="flow">
        <li><b>A camera over the belt,</b> with a ring of light. A phone on an arm is enough to begin with.</li>
        <li><b>A key in every scanner,</b> which the company names once in the contract.</li>
        <li><b>A place for doubtful boxes,</b> where a person looks at them.</li>
        <li><b>Money behind every box</b> until it has arrived. Other people can put it in, for rent.</li>
      </ul>
    </div>
  </div>`,

  // ───────────────────────────── Architecture ───────────────
  `<h2>Architecture</h2>
  <p class="wide">If you know payment channels, this is one for responsibility. People sign receipts between themselves, and a contract that belongs to nobody turns the missing receipt into a payment.</p>
  <div class="beside even">
    <figure><img src="${picture("parts")}" alt="The seller, the warehouse, the courier and the buyer give each other signed receipts. A relay or any wallet sends them to the contracts."></figure>
    <div>
      <h3>An honest order takes three transactions</h3>
      <ol class="flow">
        <li><b>Open.</b> The seller and both carriers have signed the terms. The buyer signs once, and the contract takes the price and locks the bonds.</li>
        <li><b>Confirm the delivery.</b> The last receipt frees the bonds and starts the return window. If a funder has offered, the seller is paid at once. The receipts in between never touch the chain.</li>
        <li><b>Finalize.</b> The window has ended, so the contract pays out.</li>
      </ol>
      <h3>A dispute</h3>
      <p>Everyone has one clock for the whole case, as in chess. Showing a receipt stops yours and starts the next person's. When the time runs out, whoever holds the baton pays.</p>
    </div>
  </div>
  <div class="gap"></div>
  ${table(["Part", "What it does", "What it cannot do", "If it disappears"], [
    ["<b>Baton</b>, the contract", "Holds the price and the bonds, keeps the deadlines, checks every signature, pays", "Look inside a box", "It cannot. It has no owner, no pause and no upgrade"],
    ["<b>Pools</b> and <b>Passkeys</b>", "Let people put money behind a carrier for rent, and check the signature of a fingerprint", "Pay backers more than there is, or move anybody's money", "The same. Nobody owns them"],
    ["<b>Phones</b>", "Make and keep their own keys, read the seal, check, sign, and keep the receipts", "Act for anyone else", "Any copy of a receipt works, from any device"],
    ["<b>The relay</b>", "Pays the gas, passes messages, and shows receipts for people whose phones are off", "Forge, change or read the locked messages, or decide anything", "Phones show each other codes, and send their receipts from any wallet"],
  ])}
  <h3 class="gap">The Web3 tools, and the job each one has</h3>
  ${table(["Tool", "What it does here"], [
    ["<b>Decentralised oracle</b>", "The seal on the box and two people who want opposite things, in place of one company's scanner"],
    ["<b>Token design</b>", "A bond covers every parcel. Backers earn rent, the carrier's own money is lost first, and a funder earns 2% for paying early. There is no coin to sell"],
    ["<b>Signatures</b>", `The payment's one-time number is the order number, so one signature pays and accepts the terms (<s>EIP-712</s> and <s>EIP-3009</s>). A fingerprint signs as well (<s>ERC-1271</s>)`],
    ["<b>NFTs</b>", "Not used, on purpose. An NFT can be sent to someone who never agreed to take it. The baton moves only when the next person signs"],
    ["<b>Zero-knowledge proofs</b>", "Not used yet. They could hide the price and the addresses"],
  ], "tools")}`,

  // ───────────────────────────── Online ───────────────
  `<h2>The contracts are online</h2>
  <p class="wide">They run on <b>${net.name}</b> (chain ${net.chainId}), and their source code is published there.</p>
  ${table(["Contract", "What it does", "Address"], [
    ["<b>Baton</b>", "Holds the money and decides who pays", contract(net.baton)],
    ["<b>Pools</b>", "Lets people stand behind a carrier with their money", contract(net.pools)],
    ["<b>Passkeys</b>", "Makes wallets that open with a fingerprint", contract(net.passkeys)],
    ["<b>Batch</b>", "Sends several signed actions as one transaction", contract(net.batch)],
    ["<b>TestRupee</b>", "Play money that anyone can make", contract(net.token)],
  ], "addresses")}
  <h3 class="gap">Every story, played there through the site</h3>
  <p class="wide">A computer pressed the buttons in a real browser, and everything after that was real. Each number opens a transaction.</p>
  ${table(["Who cheats", "How it ended", "Transactions"], [...live.stories, ...live.more].map((s) =>
    [s.title, s.end, s.txs.map((x, i) => a(`${net.explorer}/tx/${x.hash}`, String(i + 1))).join(" ")]), "played")}
  <h3 class="gap">It has to work at a real door</h3>
  <div class="cards three">
    <div><h3>Cash</h3><p>About ${a("https://www.ibef.org/news/upi-overtakes-cash-on-delivery-on-india-s-d2c-websites-for-first-time", "44% of orders")} on Indian brands' own websites are paid at the door. The courier keeps the notes, and in the same transaction the same amount leaves the courier's bond.</p></div>
    <div><h3>No internet, no wallet</h3><p>Two phones show each other moving codes, and a fingerprint signs. The phones speak Telugu, Hindi and English, and read every step aloud.</p></div>
    <div><h3>A courier with no money</h3><p>People who trust them can put up the bond for rent. The courier's own part is lost first, so vouching for yourself gains nothing.</p></div>
  </div>`,

  // ───────────────────────────── Safety and limits ───────────────
  `<h2>Safety, privacy and cost</h2>
  <div class="cards two">
    <div><h3>Nobody has special rights</h3><p>There is no owner and no admin. Every function that moves money is protected against re-entry. A payment that cannot be delivered waits to be collected, so one bad address cannot freeze an order. A signature counts for one order, in one contract, on one chain.</p></div>
    <div><h3>One honest person against everybody else</h3><p>A script plays every dispute the way a chess program plays a game: ${show(every.positions)} situations and ${show(every.moves)} moves. It found a real hole, which is closed. Another script breaks the contracts in 464 ways, and a test notices every one.</p></div>
    <div><h3>What the chain never sees</h3><p>Names, phone numbers, home addresses, the product, its serial number, the photos, and the receipts in between unless there is a dispute. Public are the price, the weight, the deadlines, the addresses in the order and each carrier's record.</p></div>
    <div><h3>What it costs</h3><p>An honest order uses ${show(honest)} gas. That was about 30 paise on Base on 30 December 2026, and about ₹18 on Ethereum. A hundred thousand orders a day would use about 1.7% of Base, and a million about 17%.</p></div>
  </div>
  <h2>What Baton cannot do</h2>
  <ul class="limits">
    <li><b>Stop a seller from packing a fake.</b> Open the box at the door, where two people see it. If you open it alone, only the reviewers can help you.</li>
    <li><b>See through a lie that two people sign.</b> Then the reviewers have to find out who it was.</li>
    <li><b>Work without money behind it.</b> Each carrier locks the full price while the parcel is on the road. If other people put it up for 12% a year, that adds about 80 paise to an ₹800 parcel, and ₹20 to a ₹20,000 phone.</li>
    <li><b>Feel the seal for you.</b> A copy printed as high as real seeds can fool a camera. A finger notices, so the phone asks for one.</li>
    <li><b>Pay in real rupees yet.</b> The demo uses play money. Which rupee token could be used in India, and under which rules, is an open question.</li>
    <li><b>Replace an outside audit.</b> Nobody but us has reviewed this code, so it should not hold real money.</li>
  </ul>
  <h2>What is new, and what comes next</h2>
  <div class="two">
    <p>Signed pickups on a chain, seals made of lentils, and recognising a random pattern again have all been done before, and the README names them. We did not find anyone who uses them <b>to decide who pays</b>. In Baton the box signs for itself, responsibility travels with it, every parcel is fully covered, and the courier's bond pays for the cash at the door.</p>
    <p>Next is a trial with real parcels, real couriers and a real belt, and reviewers who are chosen at random from a larger group. Zero-knowledge proofs could hide the price and the addresses. ONDC would be a good first home, because there the seller's app, the buyer's app and the courier are different companies already.</p>
  </div>
  <p class="small">Built with Solidity 0.8.30, OpenZeppelin, Foundry, TypeScript, viem, React, Vite and Hono. The seal is read by our own code, with no image library. A computer made the pictures of the box, the seal and the places in this document.</p>`,
];

/** The rupee sign is in the second file. */
const fonts = [["latin-ext", "U+0100-02BA, U+1E00-1E9F, U+20A0-20AB, U+20AD-20C0"], ["latin", "U+0000-00FF, U+2000-206F, U+20AC, U+2122, U+2212"]]
  .map(([part, range]) => `@font-face { font-family: "Anek"; font-weight: 100 800; unicode-range: ${range}; src: url(${
    data(`node_modules/@fontsource-variable/anek-latin/files/anek-latin-${part}-wght-normal.woff2`, "font/woff2")}) format("woff2"); }`).join("");
const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Baton: project documentation</title>
<style>${fonts}${read("scripts/document.css")}</style></head>
<body>${pages.map((p, i) => `<section class="page${i ? "" : " first"}"><div class="in">${p}</div>${i ? `<footer><b>Baton</b><span>${i + 1}</span></footer>` : ""}</section>`).join("")}</body></html>`;

const file = join(process.env.KEEP ?? tmpdir(), "baton-document.html");
writeFileSync(file, html);
const chrome = await launch();
try {
  const page = await chrome.device(pathToFileURL(file).href);
  await page.see("In short");
  await page.run(`document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode())))`);
  const full = await page.run<number[]>(`[...document.querySelectorAll(".page .in")].map((p) => Math.round(100 * p.scrollHeight / p.clientHeight))`);
  if (full.some((n) => n > 100)) throw new Error(`Page ${full.findIndex((n) => n > 100) + 1} is too full. How full they are: ${full.join("%, ")}%`);
  const { data: pdf } = await page.ask<{ data: string }>("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, generateTaggedPDF: true, generateDocumentOutline: true });
  writeFileSync(here("docs/Baton.pdf"), Buffer.from(pdf, "base64"));
  console.log(`docs/Baton.pdf, ${pages.length} pages, ${Math.round((pdf.length * 3) / 4096)} KB`);
} finally {
  chrome.stop();
}
process.exit(0);
