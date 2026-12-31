import { useEffect, useState } from "react";
import type { Trick } from "../../../shared/seal/draw.ts";
import type { Sealed } from "../../../shared/seal/seal.ts";
import type { Sight } from "../../../shared/seal/session.ts";
import lights from "../../../docs/images/light.jpg";
import lit from "../../../docs/light.json";
import measured from "../../../docs/seal.json";
import { Tick } from "../marks.tsx";
import { SealLabel } from "./Label.tsx";
import { Lens, LensView, useLens, wantOf, type Drawn as Seal } from "./lens.tsx";
import { SealCamera, wordsFor } from "./SealCamera.tsx";

const TRICKS: [Trick, string, string][] = [
  ["whole", "Nothing happens to it", "The next person checks the box."],
  ["photo", "Print a photo of the seal", "Open the box, and stick the photo on instead."],
  ["opened", "Peel the tape and press it back", "Some of the seeds roll a little."],
  ["cut", "Cut along the opening", "Then join the two halves again."],
  ["other", "Make a new seal", "With the same kind of seeds and tape."],
];

const upper = (text: string) => text[0].toUpperCase() + text.slice(1);
const passed = (all: { verdicts: { whole?: number } }[]) => all.reduce((n, { verdicts }) => n + (verdicts.whole ?? 0), 0);
/** The same four seals in every kind of light, added up. */
const inLight = lit[0].ways.map(({ way }, k) => {
  const all = lit.map(({ ways }) => ways[k]);
  return { way, seals: all.reduce((n, { seals }) => n + seals, 0), whole: passed(all) };
});

export function SealPage() {
  const [own, setOwn] = useState(false);
  return (
    <>
      <section className="wrap hero sealhero">
        <h1>A pinch of mustard seeds closes the box</h1>
        <p>
          Scatter them in a printed square, right across the opening, and put clear tape on top. Nobody can lay them the
          same way twice, and opening the box moves them. The phone turns the pattern into the key that signs for this box.
        </p>
      </section>
      <section className="wrap tryseal">
        {own ? <Own back={() => setOwn(false)} /> : <Drawn />}
        {!own && (
          <div className="ownseal">
            <SealLabel />
            <div>
              <h2>Try it with real seeds</h2>
              <p>Print the label, or show it on another screen to try the first step. Then scan it with this device's camera.</p>
              <a className="go" href="#/label">Print the label</a>
              <button className="go quiet" onClick={() => setOwn(true)}>Use my camera</button>
            </div>
          </div>
        )}
      </section>
      <section className="ink">
        <div className="wrap why">
          <div>
            <h2>What the phone looks at</h2>
            <p>The chain cannot see a box. It only checks a signature, so the phone has to be hard to fool.</p>
          </div>
          <dl>
            <div><dt>Where every seed lies</dt><dd>512 spots are compared in pairs. Together they make a key, and its address is written into the order before the box leaves.</dd></div>
            <div><dt>How high the seeds stand</dt><dd>When you tilt the phone, real seeds shift against the printed square, because they stand about a millimetre above it. A photo does not.</dd></div>
            <div><dt>Whether the printed lines still run straight</dt><dd>A knife that follows the opening has to cross two of them, and the halves never meet perfectly again.</dd></div>
          </dl>
        </div>
      </section>
      <section className="wrap facts sealfacts">
        <img className="lights" src={lights} width={1620} height={1080} loading="lazy" alt="One seal six times: under office lamps, a tube light, a window, the sun, a bulb and the phone's own lamp" />
        <div>
          <h2>One seal in six kinds of light</h2>
          <p>Light is what fools a camera. In these pictures a computer followed every ray, from the lamp through the tape to the seeds and back. One phone learned each seal, and another phone checked it in another light.</p>
          <Accepted rows={inLight} />
        </div>
      </section>
      <section className="wrap facts sealfacts">
        <div>
          <h2>What it said to {measured.reduce((n, m) => n + m.seals, 0)} drawn seals</h2>
          <Accepted rows={measured.map(({ way, seals, verdicts }) => ({ way, seals, whole: passed([{ verdicts }]) }))} />
        </div>
        <div>
          <h2>What it cannot do</h2>
          <p>A computer made all of these pictures, with tilt, blur, shadows and shine. Real seeds and real phones still have to be tried.</p>
          <p>Somebody could print the seeds on a sheet and raise it by a millimetre. The camera cannot tell, but a finger can, so the app asks people to feel the seeds before they sign.</p>
          <p>The key is no secret. Anyone who has seen the seal can make it again, so it says which seal this is. The person who takes the box checks that it is whole, because they pay if it is not.</p>
        </div>
      </section>
    </>
  );
}

const Accepted = ({ rows }: { rows: { way: string; seals: number; whole: number }[] }) => (
  <table>
    <thead><tr><th>What was shown</th><th>Accepted</th></tr></thead>
    <tbody>{rows.map(({ way, seals, whole }) => <tr key={way}><th>{upper(way)}</th><td>{whole} of {seals}</td></tr>)}</tbody>
  </table>
);

/** A seal drawn by the computer and photographed the way a phone would, with the real code reading it. */
function Drawn() {
  const [lens] = useState(() => new Lens());
  const [seal, setSeal] = useState<Seal | null>(null);
  const [trick, setTrick] = useState<Trick | null>(null);
  useLens(lens);
  const pack = async () => {
    setSeal(null);
    setTrick(null);
    setSeal(await lens.learn());
  };
  const check = (k: Trick) => {
    setTrick(k);
    void lens.read(seal!, k);
  };
  useEffect(() => {
    void pack();
    return () => lens.stop();
  }, []); // eslint-disable-line

  const { sight } = lens;
  const ended = sight?.step === "done" || sight?.step === "stop";
  const [title, body] = !seal || !trick
    ? seal ? ["The seal is ready", `Its key belongs to ${wantOf(seal.sealed).address.slice(0, 10)}…, and that is now in the order.`]
      : ["The seller's phone learns the seal", "It looks at the seeds from a few sides."]
    : !ended ? ["The next person checks it", "The same code that runs on a phone is reading these pictures."]
      : sight.step === "done" ? ["The seal is whole", `Every seed is in place, and they stand ${sight.mm!.toFixed(1)} mm above the paper.`] : wordsFor(sight.why!, false);
  return (
    <div className="drawn">
      <LensView lens={lens} />
      <div className="label">
        <h2 aria-live="polite" className={ended && sight?.step === "stop" ? "oops" : undefined}>{title}</h2>
        <p>{body}</p>
        {trick && ended && <Results sight={sight} />}
        {seal && (
          <>
            <h3>What happens to it on the way?</h3>
            <ul className="tricks">
              {TRICKS.map(([k, name, how]) => (
                <li key={k}>
                  <button aria-pressed={trick === k} disabled={!!trick && !ended} onClick={() => check(k)}><b>{name}</b><span>{how}</span></button>
                </li>
              ))}
            </ul>
            <button className="linkish" disabled={!!trick && !ended} onClick={pack}>Scatter new seeds</button>
          </>
        )}
      </div>
    </div>
  );
}

const Results = ({ sight }: { sight: Sight }) => {
  const right = sight.why !== "other";
  return (
    <ul className="checks">
      <li><Tick ok={right} /><span>Pattern</span><b>{right ? "The right one" : "Another one"}</b></li>
      {right && <li><Tick ok={sight.why !== "flat"} /><span>Seeds</span><b>{sight.why === "flat" ? "Flat, a photo" : `${sight.mm!.toFixed(1)} mm high`}</b></li>}
      {right && sight.why !== "flat" && <li><Tick ok={!sight.why} /><span>Untouched</span><b>{sight.why === "cut" ? "Cut" : sight.why === "moved" ? "Seeds moved" : "Yes"}</b></li>}
    </ul>
  );
};

/** The same thing with a real label in front of a real camera. */
function Own({ back }: { back: () => void }) {
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [again, setAgain] = useState(false);
  const [result, setResult] = useState<boolean | null>(null);
  return (
    <div className="drawn own">
      {!sealed ? <SealCamera want={null} done={setSealed} cancel={back} />
        : again ? <SealCamera want={[wantOf(sealed)]} done={() => { setResult(true); setAgain(false); }} refuse={() => { setResult(false); setAgain(false); }} cancel={() => setAgain(false)} />
          : <SealLabel />}
      <div className="label">
        <h2>{!sealed ? "Show it your seal" : result === null ? "It knows your seal" : result ? "The seal is whole" : "It would not accept that"}</h2>
        <p>{!sealed ? "The label, a pinch of mustard seeds in the square, and clear tape on top."
          : result === null ? `Its key belongs to ${wantOf(sealed).address}. Now check it again, or try to fool it: take a photo of it, move a few seeds, or cut the label.`
            : "Try something else with it, or start again with a new one."}</p>
        {sealed && !again && <button className="go" onClick={() => { setResult(null); setAgain(true); }}>Check a seal</button>}
        {sealed && !again && <button className="go quiet" onClick={() => { setSealed(null); setResult(null); }}>Learn a new one</button>}
      </div>
    </div>
  );
}
