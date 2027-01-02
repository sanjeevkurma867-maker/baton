import { Camera, Eye, Image, KeyRound, Layers, Printer, Scissors, Shuffle, Sprout, Undo2, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Trick } from "../../../shared/seal/draw.ts";
import type { Sealed } from "../../../shared/seal/seal.ts";
import type { Sight, Why } from "../../../shared/seal/session.ts";
import lights from "../../../docs/images/light.jpg";
import lit from "../../../docs/light.json";
import measured from "../../../docs/seal.json";
import { Tick } from "../marks.tsx";
import { AddressTag, Art, Bones, Icon } from "../ui.tsx";
import { SealLabel } from "./Label.tsx";
import { Lens, LensView, useLens, wantOf, type Drawn as Seal } from "./lens.tsx";
import { Cut, Height, Pattern } from "./Looks.tsx";
import { SealCamera, wordsFor } from "./SealCamera.tsx";

const TRICKS: [Trick, string, string, LucideIcon][] = [
  ["whole", "Nothing happens to it", "The next person checks the box.", Eye],
  ["photo", "Print a photo of the seal", "Open the box, and stick the photo on instead.", Image],
  ["opened", "Peel the tape and press it back", "Some of the seeds roll a little.", Undo2],
  ["cut", "Cut along the opening", "Then join the two halves again.", Scissors],
  ["other", "Make a new seal", "With the same kind of seeds and tape.", Shuffle],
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
    <div className="sealpage">
      <section className="banner field sealtop">
        <Art of="close" className="seeds" eager sizes="(max-width: 760px) 100vw, 60vw" />
        <div className="wrap">
          <div className="text">
            <h1>A pinch of mustard seeds closes the box</h1>
            <p className="lead">
              Scatter them in a printed square, right across the opening, and put clear tape on top. Nobody can lay them the
              same way twice, and opening the box moves them. The phone turns the pattern into the key that signs for this box.
            </p>
          </div>
        </div>
      </section>

      <section className="wrap tryseal">
        {own ? <Own back={() => setOwn(false)} /> : <Drawn />}
        {!own && (
          <div className="ownseal card">
            <div className="sticker"><SealLabel /></div>
            <div>
              <h2>Try it with real seeds</h2>
              <p>Print the label, or show it on another screen to try the first step. Then scan it with this device's camera.</p>
              <div className="row">
                <a className="go" href="#/label"><Icon of={Printer} />Print the label</a>
                <button className="go quiet" onClick={() => setOwn(true)}><Icon of={Camera} />Use my camera</button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="field glow looks">
        <div className="wrap">
          <div className="head">
            <h2>What the phone looks at</h2>
            <p>The chain cannot see a box. It only checks a signature, so the phone has to be hard to fool.</p>
          </div>
          <dl>
            <div><Pattern /><dt>Where every seed lies</dt><dd>512 spots are compared in pairs. Together they make a key, and its address is written into the order before the box leaves.</dd></div>
            <div><Height /><dt>How high the seeds stand</dt><dd>When you tilt the phone, real seeds shift against the printed square, because they stand about a millimetre above it. Seeds in a photo do not.</dd></div>
            <div><Cut /><dt>Whether the printed lines still run straight</dt><dd>A knife that follows the opening has to cross two of them, and the halves never meet perfectly again.</dd></div>
          </dl>
        </div>
      </section>

      <section className="wrap measured">
        <img className="lights" src={lights} width={1620} height={1080} loading="lazy" alt="One seal six times: under office lamps, a tube light, a window, the sun, a bulb and the phone's own lamp" />
        <div>
          <h2>One seal in six kinds of light</h2>
          <p>Light is what fools a camera. In these pictures a computer followed every ray, from the lamp through the tape to the seeds and back. One phone learned each seal, and another phone checked it in another light.</p>
          <Accepted rows={inLight} />
        </div>
      </section>

      <section className="wrap measured">
        <div>
          <h2>What it said to {measured.reduce((n, m) => n + m.seals, 0)} drawn seals</h2>
          <Accepted rows={measured.map(({ way, seals, verdicts }) => ({ way, seals, whole: passed([{ verdicts }]) }))} />
        </div>
        <div className="cannot">
          <h2>What it cannot do</h2>
          <ul>
            <li><Icon of={Camera} size={24} /><p>A computer made all of these pictures, with tilt, blur, shadows and shine. These numbers do not cover real seeds and real phones yet.</p></li>
            <li><Icon of={Sprout} size={24} /><p>Somebody could print the seeds on a sheet and raise it by a millimetre. The camera cannot tell, but a finger can, so the app asks people to feel the seeds before they sign.</p></li>
            <li><Icon of={KeyRound} size={24} /><p>The key is no secret. Anyone who has seen the seal can make it again, so it says which seal this is. The person who takes the box checks that it is whole, because they pay if it is not.</p></li>
          </ul>
        </div>
      </section>
    </div>
  );
}

/** How many it let through. For the real seal that should be all of them, and for a trick none. */
function Accepted({ rows }: { rows: { way: string; seals: number; whole: number }[] }) {
  const real = rows.filter(({ way }) => way.startsWith("whole"));
  const groups = [["The real seal, which it should accept", real], ["Tricks, which it should refuse", rows.filter((r) => !real.includes(r))]] as const;
  const name = (way: string) => (way === "whole" ? "In another light" : upper(way.replace(/^whole, /, "")));
  return (
    <table className="bars">
      <thead className="unseen"><tr><th>What was shown</th><th>Accepted</th></tr></thead>
      {groups.map(([title, of], trick) => (
        <tbody key={title}>
          <tr><th colSpan={2} scope="rowgroup">{title}</th></tr>
          {of.map(({ way, seals, whole }) => (
            <tr key={way} className={whole === (trick ? 0 : seals) ? "right" : "wrong"}>
              <th scope="row">{name(way)}</th>
              <td><i><em style={{ width: `${(100 * whole) / seals}%` }} /></i><b>{whole} of {seals}</b></td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  );
}

/** A seal drawn by the computer and photographed the way a phone would, with the real code reading it. */
function Drawn() {
  const [lens] = useState(() => new Lens());
  const [seal, setSeal] = useState<Seal | null>(null);
  const [trick, setTrick] = useState<Trick | null>(null);
  /** What the phone said to each trick so far, and whether it was right. */
  const [tried, setTried] = useState<Partial<Record<Trick, "Accepted" | "Refused">>>({});
  useLens(lens);
  const pack = async () => {
    setSeal(null);
    setTrick(null);
    setTried({});
    setSeal(await lens.learn());
  };
  const check = async (k: Trick) => {
    setTrick(k);
    const { step } = await lens.read(seal!, k);
    setTried((all) => ({ ...all, [k]: step === "done" ? "Accepted" : "Refused" }));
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
    <div className="drawn card">
      <div className="lens">
        <LensView lens={lens} />
        <p>The pictures are drawn. The code that reads them is the code on the phones.</p>
      </div>
      <div className="label">
        <h2 aria-live="polite" className={ended && sight?.step === "stop" ? "oops" : undefined}>{title}</h2>
        <p>{body}</p>
        {trick && ended && <Results sight={sight} />}
        {!seal && <Bones of={5} />}
        {seal && (
          <>
            <h3>What happens to it on the way?</h3>
            <ul className="tricks">
              {TRICKS.map(([k, name, how, icon]) => (
                <li key={k}>
                  <button aria-pressed={trick === k} aria-busy={trick === k && !ended} disabled={!!trick && !ended} onClick={() => check(k)}>
                    <Icon of={icon} size={22} /><b>{name}</b><span>{how}</span>
                    {tried[k] && !(trick === k && !ended) && <em className={(tried[k] === "Accepted") === (k === "whole") ? "pill good" : "pill bad"}>{tried[k]}</em>}
                  </button>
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

type Row = [LucideIcon, string, ReactNode];
const MAKE: Row[] = [
  [Printer, "A printed label", <>On plain paper, at its real size. <a href="#/label">Open the labels</a></>],
  [Sprout, "A pinch of mustard seeds", "Drop about a hundred of them in the square."],
  [Layers, "Clear tape on top", "Press it down, so that no seed can roll."],
  [Camera, "About 20 cm from the camera", "When the page says so, tilt the phone or the label slowly."],
];
const FOOL: Row[] = [
  [Image, "Photograph it", "Show the camera the photo and not the seal."],
  [Undo2, "Peel the tape a little", "Then press it back, as if nothing happened."],
  [Scissors, "Cut it through the middle", "Then join the two halves again."],
  [Shuffle, "Make a second one", "With the same seeds and the same tape."],
];
const Rows = ({ of }: { of: Row[] }) => (
  <ul className="howto">{of.map(([icon, what, how]) => <li key={what}><Icon of={icon} size={22} /><b>{what}</b><span>{how}</span></li>)}</ul>
);

/** The printed square, and every seed that counts in the place where the camera saw it. */
function SeedMap({ sight: { corners, dots } }: { sight: Sight }) {
  const [xs, ys] = [corners!.map((p) => p.x), corners!.map((p) => p.y)];
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const side = Math.max(Math.max(...xs) - left, Math.max(...ys) - top);
  const room = side * 0.09;
  return (
    <figure className="seedmap">
      <svg viewBox={`${left - room} ${top - room} ${side + 2 * room} ${side + 2 * room}`} aria-hidden="true">
        <polygon points={corners!.map((p) => `${p.x},${p.y}`).join(" ")} />
        {dots.map((d, k) => <circle key={k} className={d.ok ? undefined : "off"} cx={d.x} cy={d.y} r={side * (d.ok ? 0.0125 : 0.02)} />)}
      </svg>
      <figcaption>{dots.every((d) => d.ok) ? "The dark spots that make the key" : "Nothing dark is left where the red spots are"}</figcaption>
    </figure>
  );
}

/** The same thing with a real label in front of a real camera. */
function Own({ back }: { back: () => void }) {
  const [sealed, setSealed] = useState<Sealed | null>(null);
  const [map, setMap] = useState<Sight | null>(null);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ why?: Why; mm: number | null } | null>(null);
  const card = useRef<HTMLDivElement>(null);
  // Every button here is below the camera on a phone, and it is gone after somebody pressed it.
  useEffect(() => {
    card.current!.focus({ preventScroll: true });
    card.current!.scrollIntoView();
  }, [sealed, checking]);
  const ended = ({ why, mm, corners, dots }: Sight) => {
    setResult({ why, mm });
    setChecking(false);
    if (corners && dots.length) setMap({ ...map!, corners, dots });
  };
  const [title, body] = !sealed ? ["Show it your seal", "The page learns where every seed lies. The pictures stay on this device."]
    : checking ? ["Show it a seal", "The same one, or one that you have changed."]
      : !result ? ["It knows your seal", "In a real order, the contract knows this address before the box leaves."]
        : result.why ? wordsFor(result.why, false)
          : ["The seal is whole", `Every seed is in place, and they stand ${result.mm!.toFixed(1)} mm above the paper.`];
  return (
    <div className="drawn own card" ref={card} tabIndex={-1}>
      <div className="lens">
        {!sealed ? <SealCamera want={null} done={(s, last) => { setSealed(s); setMap(last); }} cancel={back} />
          : checking ? <SealCamera want={[wantOf(sealed)]} done={(_, last) => ended(last)} refuse={(_, last) => ended(last)} cancel={() => setChecking(false)} />
            : <SeedMap sight={map!} />}
      </div>
      <div className="label">
        <h2 aria-live="polite" className={!checking && result?.why ? "oops" : undefined}>{title}</h2>
        <p>{body}</p>
        {sealed && !checking && !result && <p className="ownkey"><AddressTag at={wantOf(sealed).address} full what="The seal" /></p>}
        {sealed && !checking && (
          <div className="row">
            <button className="go" onClick={() => { setResult(null); setChecking(true); }}>{result ? "Check another one" : "Check a seal"}</button>
            <button className="go quiet" onClick={() => { setSealed(null); setResult(null); }}>Learn a new one</button>
          </div>
        )}
        {sealed && <h3>Can you fool it?</h3>}
        <Rows of={sealed ? FOOL : MAKE} />
      </div>
    </div>
  );
}
