// What Baton would mean for a real warehouse: a belt that never stops for a signature, how fast it can run, what a
// parcel costs, and what has to change in the building.
import { ArrowRight, Camera, KeyRound, PackageSearch, Store, Truck, Vault, Warehouse as Hall, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import belts from "../../../docs/belt.json";
import type { Chain } from "../../../shared/chain.ts";
import { Icon } from "../ui.tsx";
import { Dock } from "./Dock.tsx";
import { costs, fakes, GAS, hourly, SEALING } from "./numbers.ts";

const count = (n: number) => n.toLocaleString("en-IN");
const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);
const SEALS = sum(belts.map((b) => b.seals)), WHOLE = sum(belts.map((b) => b.passed.whole));
const FAKES = sum(belts.map((b) => fakes(b).shown)), FOOLED = sum(belts.map((b) => fakes(b).passed));

export function Warehouse({ chain }: { chain: Chain | null }) {
  const [round, setRound] = useState(0);
  return (
    <div className="house">
      <Dock key={round} chain={chain} again={() => { window.scrollTo({ top: 0 }); setRound(round + 1); }} />

      <section className="wrap speed" id="speed">
        <div className="text">
          <h2>One camera keeps up with a real belt</h2>
          <p>
            It needs only a few pictures, so it reads the seal while the box moves on. With two cameras and three speeds, we
            let the same code read {SEALS} whole seals, and {FAKES} that were opened, cut, copied or swapped.
          </p>
          <dl className="numbers">
            <div><dt>{WHOLE} of {SEALS}</dt><dd>whole seals passed</dd></div>
            <div><dt>{FOOLED} of {FAKES}</dt><dd>of the others did</dd></div>
          </dl>
          <p className="small">
            Every picture was drawn by a computer, with the blur, the shine and the noise of a real camera. A real belt
            shakes and real tape gets dirty, so it still has to be tried in a real warehouse.
          </p>
        </div>
        <table className="card">
          <thead><tr><th scope="col">Camera</th><th scope="col">Belt</th><th scope="col">Boxes an hour</th><th scope="col">Time to read</th></tr></thead>
          <tbody>
            {belts.map((b) => (
              <tr key={b.camera + b.speed}>
                <th scope="row">{b.camera.split(",")[0]}<span>{b.camera.split(",")[1].replace(" a second", "").trim().replace(" pictures", "")} pictures a second</span></th>
                <td>{b.speed.toLocaleString("en-IN", { minimumFractionDigits: 1 })} m/s</td><td>{count(hourly(b.speed))}</td><td>{b.seconds.toFixed(2)} s</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <Costs />

      <section className="wrap changes" id="changes">
        <h2>What changes in the building</h2>
        <p className="lead">The belt, the software and the barcodes stay. Four things are new.</p>
        <ul>
          <Need of={Camera} what="A camera over the belt">It looks down from 30 cm, with a ring of light around it. A phone on an arm is enough to begin with.</Need>
          <Need of={KeyRound} what="A key in every scanner">The company names each key once in the contract, and stops a lost one with a single signature.</Need>
          <Need of={PackageSearch} what="A place for doubtful boxes">If the camera refuses a seal, the box goes to the side. A person looks at it while the belt goes on.</Need>
          <Need of={Vault} what="Money behind every box">The full price is locked until the parcel has arrived. <a href="#/carriers">Other people can put it in</a> and earn for it.</Need>
        </ul>
      </section>

      <section className="wrap joins" id="joins">
        <h2>Why each of them would join</h2>
        <dl>
          <div><Icon of={Hall} size={28} /><dt>The warehouse and the courier</dt><dd>They can show what they handed over, and that it was closed. Without their signature nobody can blame them for what happened later.</dd></div>
          <div><Icon of={Store} size={28} /><dt>The seller</dt><dd>Whoever loses the parcel pays its full price, from money that is already locked. Nobody has to accept a claim first.</dd></div>
          <div><Icon of={Truck} size={28} /><dt>The marketplace</dt><dd>It does not have to judge its own warehouse any more. Buyers and sellers can read every decision for themselves.</dd></div>
        </dl>
        <div className="honest">
          <h3>What a scanner cannot do</h3>
          <ul>
            <li><b>Prove when a stolen scanner signed.</b> The thief can write an earlier time on a receipt, if whoever gives the box away signs the same lie. So a company should stop a lost scanner at once, and compare its receipts with its boxes every evening.</li>
            <li><b>See the whole box.</b> The camera looks at the seal. Somebody who cuts the bottom open gets past it, and then the weight on the next receipt is the only trace.</li>
          </ul>
        </div>
      </section>

      <section className="field glow last">
        <div className="wrap"><h2>Now try to get a seal past the camera</h2><a className="go" href="#/seal">Fool the seal<Icon of={ArrowRight} /></a></div>
      </section>
    </div>
  );
}

const Need = ({ of, what, children }: { of: LucideIcon; what: string; children: ReactNode }) => (
  <li><Icon of={of} size={28} /><h3>{what}</h3><p>{children}</p></li>
);

const rupee = (n: number) => `₹${n.toLocaleString("en-IN", n < 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`;
/** Indians count large sums in lakh and crore. */
const large = (n: number) => n >= 1e7 ? `₹${(n / 1e7).toLocaleString("en-IN", { maximumSignificantDigits: 3 })} crore` : n >= 1e5 ? `₹${(n / 1e5).toLocaleString("en-IN", { maximumSignificantDigits: 3 })} lakh` : `₹${count(Math.round(n))}`;

/** What a parcel costs with Baton. Everybody can put in the numbers of their own warehouse. */
function Costs() {
  const [price, setPrice] = useState(800);
  const [parcels, setParcels] = useState(1_000);
  const [days, setDays] = useState(3);
  const [rent, setRent] = useState(12);
  const { bonds, all, pays } = costs(price, days, rent);
  const parts: [string, string, number][] = [
    ["Rent for two bonds", `Two companies lock ${rupee(price)} for ${days} ${days === 1 ? "day" : "days"}`, bonds],
    ["Label, tape and seeds", "Our guess", SEALING], ["Gas for the order", "On Base, 30 December 2026", GAS],
  ];
  return (
    <section className="field glow costs" id="costs">
      <div className="wrap">
        <div className="text">
          <h2>What it costs, and when it pays</h2>
          <p>Put in the numbers of a warehouse you know.</p>
          <div className="sliders">
            <Slide name="Price of a parcel" show={`₹${count(price)}`} value={price} set={setPrice} min={200} max={20_000} step={100} />
            <Slide name="Parcels a day" show={count(parcels)} value={parcels} set={setParcels} min={100} max={50_000} step={100} />
            <Slide name="Days on the road" show={`${days}`} value={days} set={setDays} min={1} max={10} step={1} />
            <Slide name="What money costs in a year" show={`${rent}%`} value={rent} set={setRent} min={4} max={24} step={1} />
          </div>
        </div>
        <div className="card bill" aria-live="polite">
          <p className="total"><b>{rupee(all)}</b> for each parcel</p>
          <ul>
            {parts.map(([what, why, n]) => (
              <li key={what}><span>{what}<small>{why}</small></span><b>{rupee(n)}</b><i aria-hidden="true"><em style={{ width: `${(100 * n) / all}%` }} /></i></li>
            ))}
          </ul>
          <p className="pays">It pays for itself if it prevents <b>one loss in {count(pays)} parcels</b>.</p>
          <p className="small">Each company has {large(price * parcels * days)} locked at any time. That is the real price of Baton, and why others can put the money in.</p>
        </div>
      </div>
    </section>
  );
}

const Slide = ({ name, show, value, set, min, max, step }: { name: string; show: string; value: number; set: (n: number) => void; min: number; max: number; step: number }) => (
  <label>
    <span>{name}</span><output>{show}</output>
    <input type="range" value={value} min={min} max={max} step={step} onChange={(e) => set(Number(e.target.value))} style={{ "--part": `${(100 * (value - min)) / (max - min)}%` } as React.CSSProperties} />
  </label>
);
