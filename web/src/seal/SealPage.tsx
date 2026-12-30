import { useEffect, useRef, useState } from "react";
import { privateKeyToAccount } from "viem/accounts";
import type { Gray } from "../../../shared/seal/find.ts";
import { copy, cut, dice, disturb, draw, photograph, scatter, sweep, type Grain, type Label } from "../../../shared/seal/draw.ts";
import type { Sealed } from "../../../shared/seal/seal.ts";
import { Session, type Sight, type Want } from "../../../shared/seal/session.ts";
import measured from "../../../docs/seal.json";
import { Tick } from "../marks.tsx";
import { SealLabel } from "./Label.tsx";
import { Finder, SealCamera, wordsFor } from "./SealCamera.tsx";

// Every point of a drawn picture needs a few random numbers, so these are the quick kind. The key is not made from them.
const roll = dice(crypto.getRandomValues(new Uint32Array(1))[0]);
const SIZE = 560;

type Trick = "whole" | "photo" | "opened" | "cut" | "other";
const TRICKS: [Trick, string, string][] = [
  ["whole", "Nothing happens to it", "The next person checks the box."],
  ["photo", "Print a photo of the seal", "Open the box, and stick the photo on instead."],
  ["opened", "Peel the tape and press it back", "Some of the seeds roll a little."],
  ["cut", "Cut along the opening", "Then join the two halves again."],
  ["other", "Make a new seal", "With the same kind of seeds and tape."],
];
const play = (trick: Trick, seeds: Grain[]): Label =>
  trick === "photo" ? copy(seeds) : trick === "opened" ? draw(disturb(roll, seeds, 0.15))
    : trick === "cut" ? cut(draw(seeds), 0.4, 0.05) : draw(trick === "other" ? scatter(roll, "mustard") : seeds);

const wantOf = ({ mark, key }: Sealed): Want => ({ mark, address: privateKeyToAccount(key).address });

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
        <div>
          <h2>What it said to {measured.reduce((n, m) => n + m.seals, 0)} drawn seals</h2>
          <table>
            <thead><tr><th>What was shown</th><th>Accepted</th></tr></thead>
            <tbody>{measured.map((m) => <tr key={m.way}><th>{m.way[0].toUpperCase() + m.way.slice(1)}</th><td>{(m.verdicts as { whole?: number }).whole ?? 0} of {m.seals}</td></tr>)}</tbody>
          </table>
        </div>
        <div>
          <h2>What it cannot do</h2>
          <p>These pictures were drawn by a computer, with tilt, blur, shadows and shine. Real seeds and real phones still have to be tried.</p>
          <p>Somebody could print the seeds on a sheet and raise it by a millimetre. The camera cannot tell, but a finger can, so the app asks people to feel the seeds before they sign.</p>
          <p>The key is no secret. Anyone who has seen the seal can make it again, so it says which seal this is. The person who takes the box checks that it is whole, because they pay if it is not.</p>
        </div>
      </section>
    </>
  );
}

/** A seal drawn by the computer and photographed the way a phone would, with the real code reading it. */
function Drawn() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [seal, setSeal] = useState<{ seeds: Grain[]; sealed: Sealed } | null>(null);
  const [now, setNow] = useState<{ trick: Trick | null; sight: Sight | null }>({ trick: null, sight: null });
  const run = useRef(0);

  const scan = async (label: Label, want: Want[] | null, trick: Trick | null): Promise<Sight | null> => {
    const mine = ++run.current;
    const session = new Session(want);
    setNow({ trick, sight: null });
    for (const shot of sweep(roll, 0.15, 60)) {
      const began = performance.now();
      const img = photograph(label, { ...shot, width: SIZE, height: SIZE, all: true }, roll);
      const sight = session.add(img);
      if (mine !== run.current) return null;
      show(canvas.current, img);
      setNow({ trick, sight });
      if (sight.step === "done" || sight.step === "stop") return sight;
      // Slow enough to follow with the eye.
      await new Promise((r) => setTimeout(r, Math.max(16, (want ? 170 : 100) - (performance.now() - began))));
    }
    return null;
  };
  const pack = async () => {
    setSeal(null);
    const seeds = scatter(roll, "mustard");
    const sight = await scan(draw(seeds), null, null);
    if (sight?.sealed) setSeal({ seeds, sealed: sight.sealed });
    else if (sight) void pack(); // too few seeds this time, so throw some new ones
  };
  useEffect(() => {
    void pack();
    return () => { run.current++; };
  }, []); // eslint-disable-line

  const { trick, sight } = now;
  const ended = sight?.step === "done" || sight?.step === "stop";
  const [title, body] = !seal || !trick
    ? seal ? ["The seal is ready", `Its key belongs to ${wantOf(seal.sealed).address.slice(0, 10)}…, and that is now in the order.`]
      : ["The seller's phone learns the seal", "It looks at the seeds from a few sides."]
    : !ended ? ["The next person checks it", "The same code that runs on a phone is reading these pictures."]
      : sight.step === "done" ? ["The seal is whole", `Every seed is in place, and they stand ${sight.mm!.toFixed(1)} mm above the paper.`] : wordsFor(sight.why!, false);
  return (
    <div className="drawn">
      <Finder sight={sight} size={SIZE}><canvas ref={canvas} width={SIZE} height={SIZE} role="img" aria-label="A drawn seal under a phone camera" /></Finder>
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
                  <button aria-pressed={trick === k} disabled={!!trick && !ended} onClick={() => scan(play(k, seal.seeds), [wantOf(seal.sealed)], k)}><b>{name}</b><span>{how}</span></button>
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

function show(canvas: HTMLCanvasElement | null, { data, width, height }: Gray) {
  const on = canvas?.getContext("2d");
  if (!on) return;
  const img = on.createImageData(width, height);
  for (let i = 0; i < data.length; i++) {
    // Paper and tape are never quite grey.
    img.data[4 * i] = Math.min(255, data[i] * 1.04 + 4);
    img.data[4 * i + 1] = data[i] * 0.99 + 2;
    img.data[4 * i + 2] = data[i] * 0.92;
    img.data[4 * i + 3] = 255;
  }
  on.putImageData(img, 0, 0);
}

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
