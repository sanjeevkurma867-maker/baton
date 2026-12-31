// Breaks the contracts on purpose, one small piece at a time, and checks that a test notices.
// A test suite that stays green while the contract is broken would prove nothing.
//   npm run test:mutants            every broken contract, about five minutes
//   npm run test:mutants -- clock   only the ones with "clock" in their name
import { spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const short = (s: string) => s.replace(/\s+/g, " ").trim();

/** One contract, and how to find things in it. */
class Source {
  readonly path: string;
  readonly text: string;
  readonly name: string;
  constructor(name: string) {
    this.name = name;
    this.path = `contracts/src/${name}.sol`;
    this.text = readFileSync(join(root, this.path), "utf8");
  }
  where(at: number) { return `${this.name}.sol:${this.text.slice(0, at).split("\n").length}`; }
  /** Where the bracket that opens at `at` closes. */
  closing(at: number): number {
    for (let i = at, depth = 0; ; ++i) {
      if (this.text[i] === "(") ++depth;
      if (this.text[i] === ")" && --depth === 0) return i;
    }
  }
}
const [baton, types, pools, passkeys] = ["Baton", "Types", "Pools", "Passkeys"].map((n) => new Source(n));

/** A contract with the text between `start` and `end` replaced. */
type Mutant = { name: string; in: Source; start: number; end: number; text: string };

/** Mistakes in the ideas behind the contracts, written by hand. */
const ideas: Mutant[] = ([
  [baton, "the responsible carrier pays nothing", "responsible == t.seller ? 0 : _take(responsible, t.price)", "uint256(0)"],
  [baton, "a bond that is exactly enough is refused", "if (a.bond - a.locked >= t.price)", "if (a.bond - a.locked > t.price)"],
  [baton, "one debt can eat the cover of another parcel", "uint256 free = a.bond - a.locked;", "uint256 free = a.bond;"],
  [baton, "every receipt starts the clock again", "+ t.response - o.spent[_player(t, o.holder)];", "+ t.response;"],
  [baton, "two people share one clock", "return who == t.seller ? 0 : _seat(t, who) + 1;", "return who == t.seller ? 0 : 1;"],
  [baton, "a scanner signs for everyone", "d.operator == party && (d.revokedAt", "(d.revokedAt"],
  [baton, "a stolen scanner cannot be stopped", "(d.revokedAt == 0 || at <= d.revokedAt)", "true"],
  [baton, "a scanner is stopped before it was lost", "at <= d.revokedAt", "at < d.revokedAt"],
  [baton, "a company wallet accepts any signature", "return party.code.length != 0 && SignatureChecker.isValidSignatureNow(party, digest, sig);", "return party.code.length != 0;"],
  [baton, "one vote decides", "if (i != seat && (uint256(before) >> (4 * i)) & 15 == named)", "if (i != seat)"],
  [baton, "the buyer of a return can be named", "responsible == t.buyer && _holds(t, o.state)", "responsible == t.buyer"],
  [baton, "any carrier can be named for a report", "o.witness != 0 && responsible == t.route[o.witness - 1]", "o.witness != 0"],
  [baton, "the wrong carrier is remembered for a report", "o.witness = uint8(_seat(t, h.from) + 1);", "o.witness = uint8(t.route.length);"],
  [baton, "the fee always goes back to the buyer", "o.flags & ESCALATED != 0 ? o.holder : t.buyer", "t.buyer"],
  [baton, "the fee always goes back to the holder", "o.flags & ESCALATED != 0 ? o.holder : t.buyer", "o.holder"],
  [baton, "a cash order holds money before the door", "(state == State.Open && !t.cash)", "state == State.Open"],
  [baton, "an order that was paid holds no money", "state == State.Delivered || (state == State.Open && !t.cash)", "state == State.Delivered"],
  [baton, "a delivered order holds no money", "state == State.Delivered || (state == State.Open && !t.cash)", "state == State.Open && !t.cash"],
  [baton, "cash is asked for at every handover", "(t.cash && h.to == t.buyer ? t.price : 0)", "(t.cash ? t.price : 0)"],
  [baton, "cash is asked for in every order", "(t.cash && h.to == t.buyer ? t.price : 0)", "(h.to == t.buyer ? t.price : 0)"],
  [baton, "the funder takes more than they are owed", "uint256 first = amount < o.owed ? amount : o.owed;", "uint256 first = o.funder == address(0) ? 0 : amount;"],
  [baton, "the seller's discount is ignored", "return uint256(t.price) - uint256(t.price) * t.feeBps / 10_000;", "return uint256(t.price);"],
  [baton, "the panel keeps one rupee short", "_pay(reviewer, t.panelFee - t.panelFee / 2);", "_pay(reviewer, t.panelFee / 2 - 1);"],
  [baton, "a route can have five carriers", "MAX_ROUTE = 4;", "MAX_ROUTE = 5;"],
  [baton, "money can be tied up for a day longer", "MAX_WINDOW = 90 days;", "MAX_WINDOW = 91 days;"],
  [baton, "a seller can give a little more away", "t.feeBps > 2_000", "t.feeBps > 2_001"],
  [baton, "the list of carriers is read from the wrong end", "_accounts[who[i] = _parties[from + i]]", "_accounts[who[i] = _parties[total - 1 - i]]"],
  [baton, "a payment for one thing can be used for another", 'abi.encode("claim", id, evidence)', 'abi.encode("advance", id)'],
  [pools, "the backers are paid after the carrier", "return Math.min(owed(), worth());", "return Math.min(owed(), worth() / 2);"],
  [pools, "nobody pays rent", "return _owed + Math.mulDiv(_owed, rate() * (block.timestamp - _since), 10_000 * 365 days);", "return _owed;"],
  [pools, "a year is a leap year", "10_000 * 365 days", "10_000 * 366 days"],
  [pools, "money outside the bond is forgotten", "baton.account(address(this)).bond + token.balanceOf(address(this))", "baton.account(address(this)).bond"],
  [pools, "money in the bond is forgotten", "baton.account(address(this)).bond + token.balanceOf(address(this))", "token.balanceOf(address(this))"],
  [pools, "the carrier needs less of their own", "STAKE_PART = 10;", "STAKE_PART = 11;"],
  [pools, "a stake that is exactly enough is refused", "own() * STAKE_PART >= theirs()", "own() * STAKE_PART > theirs()"],
  [pools, "a new backer gets one share for each rupee", "totalSupply() == 0 ? amount : Math.mulDiv(amount, totalSupply(), _owed)", "amount"],
  [pools, "whoever leaves takes everything", "uint256 amount = Math.mulDiv(theirs(), shares, totalSupply());", "uint256 amount = theirs();"],
  [pools, "whoever leaves is still owed something", "_owed -= Math.mulDiv(_owed, shares, totalSupply());", "_owed -= Math.mulDiv(_owed, shares, totalSupply()) / 2;"],
  [pools, "a pool signs for another rent", "uint16(bytes2(signature[end - 2:])) == rent", "true"],
  [pools, "anyone signs for a pool", "&& SignatureChecker.isValidSignatureNowCalldata(who, digest, signature[:end - 2])", ""],
  [pools, "a signature that is too short stops the pool", "end > 2 && uint16", "uint16"],
  [pools, "a trap can pass for a pool", "return carrier <= type(uint160).max && address(poolOf(address(uint160(carrier)), rate)) == who;", "return true;"],
  [pools, "the rent can be above the limit", "rate > 10_000", "rate > 10_001"],
  [pools, "all pools have the same address", "bytes memory terms = abi.encode(carrier, rate);", "bytes memory terms = abi.encode(carrier, uint256(0) * rate);"],
  [pools, "a payment to one side can be used for the other", 'abi.encode("stake", salt)', 'abi.encode("back", salt)'],
  [passkeys, "anybody's fingerprint opens a wallet", "readable && WebAuthn.verify(abi.encodePacked(digest), auth, x, y)", "readable"],
  [passkeys, "touching the phone is enough", "auth, x, y)", "auth, x, y, false)"],
  [passkeys, "the wallet of a key has another address", "abi.encode(x, y), 0);\n    }\n}", "abi.encode(y, x), 0);\n    }\n}"],
] as [Source, string, string, string][]).map(([file, name, from, text]) => {
  const start = file.text.indexOf(from);
  if (start < 0 || file.text.indexOf(from, start + 1) >= 0) throw new Error(`"${name}" no longer fits exactly one place in ${file.path}.`);
  return { name, in: file, start, end: start + from.length, text };
});

/** Splits `a || b(c || d)` into `a` and `b(c || d)`. */
function parts(text: string, by: string): string[] {
  const out = [""];
  for (let i = 0, depth = 0; i < text.length; ++i) {
    if (text[i] === "(") ++depth;
    if (text[i] === ")") --depth;
    if (depth === 0 && text.startsWith(by, i)) { out.push(""); i += by.length - 1; } else out[out.length - 1] += text[i];
  }
  return out;
}

/** Takes one condition out of every `if (...) revert`, and moves every limit in it by one. Any other
 *  `if` gets a wrong answer: always yes, then always no. */
function* questions(file: Source): Generator<Mutant> {
  const { text: source } = file;
  const seen = new Set<number>();
  for (const m of source.matchAll(/\bif \(/g)) {
    const start = m.index + 4, end = file.closing(m.index + 3);
    const no = /^\s*(\{\s*)?(revert [^;]+);/.exec(source.slice(end + 1));
    if (!no) {
      const name = (answer: string) => `${file.where(start)}, always ${answer}: ${short(source.slice(start, end))}`;
      yield { name: name("yes"), in: file, start, end, text: "true" };
      yield { name: name("no"), in: file, start, end, text: "false" };
      continue;
    }
    seen.add(end + 1 + no[0].indexOf("revert"));
    const all = parts(source.slice(start, end), " || ");
    for (const [i, one] of all.entries()) {
      // Taking money is part of this check. Leave the taking in, and ignore how much there was.
      const rest = one.includes("_take(") ? all.map((p) => (p === one ? p.replace("!=", ">") : p)) : all.filter((_, j) => j !== i);
      yield { name: `${file.where(start)}, never checks: ${short(one)}`, in: file, start, end, text: rest.join(" || ") || "false" };
      for (const c of one.matchAll(/ (<=|>=|<|>) /g)) {
        const at = start + all.slice(0, i).join(" || ").length + (i ? 4 : 0) + c.index + 1;
        const text = { "<=": "<", ">=": ">", "<": "<=", ">": ">=" }[c[1]]!;
        yield { name: `${file.where(at)}, ${text} in place of ${c[1]}: ${short(one)}`, in: file, start: at, end: at + c[1].length, text };
      }
    }
  }
  for (const m of source.matchAll(/revert [^;]+;/g)) {
    if (!seen.has(m.index)) yield { name: `${file.where(m.index)}, lets it pass: ${m[0]}`, in: file, start: m.index, end: m.index + m[0].length, text: "{}" };
  }
}

/** Leaves out one step: something written down, a payment, a check in a function of its own. */
function* steps(file: Source): Generator<Mutant> {
  const body = file.text.search(/function (open|back|create)\(/);
  const step = /(?<=\n\s+(?:if \(.*\) |else |for \(.*\) )*)(?:(?:\([\w.]+(?:, [\w.]+)*\)|[\w.]+(?:\[.*?\])*(?:\.\w+)?) (?:[-+|&]?=) [^;]+|(?:\+\+|--)\w[^;]*|delete [^;]+|_\w+\([^;]*\)|(?:token|baton|_parties|Clones)\.\w+\([^;]*\)|return);/g;
  for (const m of file.text.matchAll(step)) {
    if (m[0].startsWith("o = ")) continue; // the compiler does not allow this one
    if (m.index > body) yield { name: `${file.where(m.index)}, leaves out: ${short(m[0])}`, in: file, start: m.index, end: m.index + m[0].length, text: "{}" };
  }
}

/** Leaves one field out of what people sign, so that it could be changed afterwards. */
function* fields(): Generator<Mutant> {
  const { text } = types;
  const from = text.indexOf("function hash(Terms");
  for (const m of text.matchAll(/keccak256\(abi\.encodePacked\(t\.\w+\)\)|(?<=[ ,])[th]\.\w+(?=[,)\n])/g)) {
    if (m.index < from) continue;
    const of = /function (\w+)\((\w+)/.exec(text.slice(text.lastIndexOf("function ", m.index)))!;
    const name = `not signed in the ${of[1] === "tap" ? "seal's tap" : of[2]}: ${/\.(\w+)\)*$/.exec(m[0])![1]}`;
    yield { name, in: types, start: m.index, end: m.index + m[0].length, text: "0" };
  }
}

const only = process.argv[2];
const all = [...ideas, ...[baton, pools, passkeys].flatMap((f) => [...questions(f), ...steps(f)]), ...fields()];
const list = all.filter((m) => !only || m.name.includes(only));
const work = mkdtempSync(join(tmpdir(), "baton-mutants-"));

function test(dir: string, suites: string): Promise<{ ran: boolean; failed: string[]; out: string }> {
  return new Promise((done) => {
    let out = "";
    const p = spawn(join(root, "node_modules/.bin/forge"), ["test", "--root", dir, "--match-contract", `^(${suites})Test$`], {
      // This way the contracts do the same, and compile several times faster.
      env: { ...process.env, FOUNDRY_VIA_IR: "false", FOUNDRY_OPTIMIZER_RUNS: "1", FOUNDRY_FUZZ_RUNS: "100", FOUNDRY_INVARIANT_RUNS: "10" },
    });
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("exit", () => {
      done({ ran: /Suite result/.test(out), failed: [...new Set([...out.matchAll(/^\[FAIL.*?\] ?(\w+)\(/gm)].map((x) => x[1]))], out });
    });
  });
}

let missed = 0;
let next = 0;
async function worker(_: unknown, i: number) {
  const dir = join(work, String(i));
  mkdirSync(join(dir, "contracts"), { recursive: true });
  for (const f of ["contracts/src", "contracts/test", "foundry.toml"]) cpSync(join(root, f), join(dir, f), { recursive: true });
  // The search through every dispute would notice many of these too, but it takes far longer than the other tests.
  rmSync(join(dir, "contracts/test/Every.t.sol"));
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
  while (next < list.length) {
    const m = list[next++];
    const { path, text } = m.in;
    writeFileSync(join(dir, path), text.slice(0, m.start) + m.text + text.slice(m.end));
    // Random play takes longest, so it only runs when nothing else has noticed.
    const order = m.in === pools ? ["Pools"] : m.in === passkeys ? ["Passkeys"] : ["Rules|Attack|Flow|Cash", "Pools|Blame|Solvency"];
    let r = await test(dir, order[0]);
    if (r.ran && !r.failed.length && order[1]) r = await test(dir, order[1]);
    writeFileSync(join(dir, path), text);
    if (r.failed.length) console.log(`caught  ${m.name}  (${r.failed[0]})`);
    else {
      ++missed;
      console.log(r.ran ? `MISSED  ${m.name}` : `DID NOT COMPILE  ${m.name}\n${/Error.*\n.*/.exec(r.out)?.[0] ?? r.out}`);
    }
  }
}
await Promise.all(Array.from({ length: Math.max(2, Math.min(8, availableParallelism() - 2)) }, worker));
rmSync(work, { recursive: true });
console.log(missed ? `\n${missed} of ${list.length} broken contracts were not caught.` : `\nAll ${list.length} broken contracts were caught.`);
process.exit(missed ? 1 : 0);
