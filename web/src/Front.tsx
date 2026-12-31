// The front page. Before you choose anything, a phone leaves the shop and a brick arrives.
import { useEffect, useState, type ReactNode } from "react";
import type { Chain } from "../../shared/chain.ts";
import { BatonArt, BoxArt, Mark, Sign, type SignOf } from "./marks.tsx";
import { NAMES, PLACES, spot } from "./scene.tsx";
import { stories, type Box, type Story } from "./story/stories.ts";

type Peek = Omit<Box, "inside"> & { inside: Box["inside"] | "closed" };
const TRIP: [Peek, number][] = [
  [{ at: "seller", inside: "phone", seal: "whole" }, 2400],
  [{ at: "warehouse", inside: "closed", seal: "whole" }, 1900],
  [{ at: "courier", inside: "closed", seal: "whole" }, 1900],
  [{ at: "buyer", inside: "closed", seal: "whole" }, 1200],
  [{ at: "buyer", inside: "brick", seal: "broken" }, 3600],
];

/** Everybody can see where the box goes, and nobody sees who opened it. Pointing at a story shows it. */
function Street({ peek }: { peek: Box | null }) {
  const [still] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [at, setAt] = useState(still ? TRIP.length - 1 : 0);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (peek || still) return;
    const timer = setTimeout(() => {
      if (at === TRIP.length - 1) setRound(round + 1);
      setAt((at + 1) % TRIP.length);
    }, TRIP[at][1]);
    return () => clearTimeout(timer);
  }, [at, round, peek, still]);
  const box = peek ?? TRIP[at][0];
  return (
    <div className="street" aria-hidden="true">
      {PLACES.map((p) => <Mark key={p} place={p} />)}
      <div key={round} className="walker" style={spot(PLACES.indexOf(box.at))}><BoxArt box={box} /></div>
    </div>
  );
}

export function Front({ chain, pick }: { chain: Chain; pick: (s: Story) => void }) {
  const [peek, setPeek] = useState<Box | null>(null);
  const choice = (s: Story) => (
    <button
      key={s.id} onClick={() => pick(s)} onPointerEnter={() => setPeek(s.peek)} onPointerLeave={() => setPeek(null)}
      onFocus={() => setPeek(s.peek)} onBlur={() => setPeek(null)}
    ><b>{s.trick}</b><span>{s.blurb}</span></button>
  );
  const cash = stories.find((s) => s.how?.cash)!;
  return (
    <>
      <section className="wrap hero">
        <h1>Who swapped the phone?</h1>
        <p>
          Sellers send their stock to someone else's warehouse. When a parcel goes wrong, the platform that runs the
          warehouse also holds the money and decides who is to blame. Baton gives that job to a smart contract.
        </p>
      </section>
      <section className="wrap">
        <h2 className="ask">Choose who cheats</h2>
        <Street peek={peek} />
        <div className="chooser">
          {PLACES.map((p) => (
            <div key={p} className="cheat">
              <h3>{NAMES[p]}</h3>
              {stories.filter((s) => s.who === p && !s.wide).map(choice)}
            </div>
          ))}
        </div>
        <div className="cheat wide">{stories.filter((s) => s.wide).map(choice)}</div>
        <p className="small under">
          Every story runs on {chain.net.name} with new keys and play money. You do not need a wallet.
        </p>
      </section>
      <section className="ink">
        <div className="wrap rule">
          <BatonArt />
          <p>You are responsible for a parcel until the next person signs for it.</p>
          <p className="small">That is the only rule. If something goes wrong, whoever cannot show the next signature pays.</p>
        </div>
      </section>
      <section className="wrap door">
        <h2>It has to work at a real door</h2>
        <ul>
          <Question sign="seeds" ask="How can a box sign?" more={<a href="#/seal">Try to fool it</a>}>
            With a pinch of mustard seeds under clear tape. A phone turns the way they fell into a key. Opening the box
            moves them, and a photo of them is flat.
          </Question>
          <Question sign="cash" ask="What if the buyer pays in cash?" more={<button className="linkish" onClick={() => pick(cash)}>See it happen</button>}>
            The courier keeps the notes, and the same amount leaves the courier's bond. So the seller does not have to
            wait for the cash.
          </Question>
          <Question sign="people" ask="What if the courier has no money for a bond?" more={<a href="#/carriers">See who stands behind whom</a>}>
            People who trust them put it in, and earn for every second. If a parcel is lost, the courier's own money
            goes first.
          </Question>
          <Question sign="codes" ask="What if there is no internet?">
            The two phones show each other moving codes. Both keep the signed receipt, and the contract hears about it
            later.
          </Question>
          <Question sign="finger" ask="What if nobody has a wallet?">
            A fingerprint is enough. The key stays inside the phone, and nobody pays for gas.
          </Question>
          <Question sign="words" ask="What if somebody does not read English?">
            The phones speak Telugu, Hindi and English, and read every step aloud.
          </Question>
        </ul>
        <a className="go" href="#/phones">Try it with real phones</a>
      </section>
      <section className="wrap compare">
        <h2>The warehouse should not be the judge</h2>
        <div className="scroll">
          <table>
            <thead><tr><td /><th scope="col">On a marketplace today</th><th scope="col">With Baton</th></tr></thead>
            <tbody>
              <tr><th scope="row">Who holds the money</th><td>The platform</td><td>A contract nobody controls</td></tr>
              <tr><th scope="row">Who keeps the records</th><td>The platform</td><td>Everyone who touched the parcel</td></tr>
              <tr><th scope="row">Who decides who pays</th><td>The platform, even when its own warehouse is at fault</td><td>The signatures, or a panel both sides chose</td></tr>
              <tr><th scope="row">When the seller is paid</th><td>Days or weeks after delivery</td><td>In the same transaction as the delivery</td></tr>
              <tr><th scope="row">When a return is refunded</th><td>After someone checks it</td><td>At the door, when the courier signs</td></tr>
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

const Question = ({ sign, ask, more, children }: { sign: SignOf; ask: string; more?: ReactNode; children: ReactNode }) => (
  <li><Sign of={sign} /><h3>{ask}</h3><p>{children}</p>{more}</li>
);
