// The type checker already refuses a sentence that has no translation. These are the things it cannot see.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { BOOKS, tell, type Sentence } from "../web/src/words.ts";

const code = (dir: string): string => readdirSync(dir, { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx?$/.test(f) && !/words\/|words\.ts$/.test(f)).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
const gaps = (s: string) => [...new Set(s.match(/\{\w+\}/g))].sort();
const SCRIPT = { te: /[\u0c00-\u0c7f]/, hi: /[\u0900-\u097f]/ };
const books = Object.entries(BOOKS) as [keyof typeof SCRIPT, Record<string, string>][];

test("both languages say every sentence and fill the same gaps", () => {
  const [[, te], [, hi]] = books;
  assert.deepEqual(Object.keys(te).sort(), Object.keys(hi).sort());
  for (const [lang, book] of books) {
    for (const [english, said] of Object.entries(book)) {
      assert.deepEqual(gaps(said), gaps(english), `${lang}: ${english}`);
      assert.match(said, SCRIPT[lang], `${lang}: ${english}`);
      // Only names stay in English letters.
      assert.deepEqual(said.replace(/\{\w+\}|Baton|https/g, "").match(/[A-Za-z]+/g), null, `${lang}: ${english}`);
      assert.equal(said, said.trim().replace(/ {2,}/g, " "), `${lang}: ${english}`);
      // A question stays a question, and a full sentence stays one.
      assert.equal(said.endsWith("?"), english.endsWith("?"), `${lang}: ${english}`);
    }
  }
});

test("a Telugu ending stands apart from the name before it", () => {
  for (const [english, said] of Object.entries(BOOKS.te)) assert.doesNotMatch(said, /\}[\u0c00-\u0c7f]/, english);
});

test("nothing is translated that nobody says", () => {
  const all = ["web/src", "shared", "server", "scripts"].map(code).join("\n");
  const lost = Object.keys(BOOKS.te).filter((s) => !all.includes(JSON.stringify(s)));
  assert.deepEqual(lost, []);
});

test("what the contract refuses most often is translated", () => {
  const said = [...readFileSync("shared/chain.ts", "utf8").matchAll(/^ {2}\w+: \(\) => "(.+)",$/gm)].map((m) => m[1]);
  assert.ok(said.length >= 5);
  assert.deepEqual(said.filter((s) => !(s in BOOKS.te)), []);
});

test("words that go into a gap are translated too", () => {
  assert.equal(tell("en", ["The {who} is responsible", { who: "courier" }]), "The courier is responsible");
  assert.equal(tell("hi", ["The {who} is responsible", { who: "courier" }]), "ज़िम्मेदारी कूरियर की है");
  assert.equal(tell("te", ["You are the {role}", { role: "seller" }]), "మీరు సెల్లర్");
  assert.equal(tell("te", "Not a sentence we know" as Sentence), "Not a sentence we know");
});
