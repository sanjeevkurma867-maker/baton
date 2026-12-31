// How the parts fit together, and what still works when one of them is gone.
import { Fragment, useState } from "react";
import type { Net } from "../../shared/protocol.ts";
import { Mark, Sign } from "./marks.tsx";
import type { Place } from "./story/world.ts";

const PEOPLE: [Place, string][] = [["seller", "Seller"], ["warehouse", "Warehouse"], ["courier", "Courier"], ["buyer", "Buyer"]];

const OFF = {
  relay: ["Our relay", "Any wallet can send the same signed actions, and the contract cannot tell the difference. Then somebody has to pay for the gas."],
  internet: ["The internet at the door", "The two phones show each other moving codes, and both keep the receipt. One of them has to reach the contract before the deadline."],
  phone: ["The courier's phone", "Whoever gave the box and whoever took it both keep the receipt, and our relay has a copy. The contract takes it from anyone."],
  contract: ["The contract", "Nobody can do that, and neither can we. It has no owner, no pause button and no way to change its rules."],
} as const;
type Off = keyof typeof OFF;

/** A receipt with its three signatures. */
const Slip = () => (
  <svg viewBox="0 0 44 56" aria-hidden="true" className="slipart">
    <path d="M3 3h38v50l-6-5-6 5-7-5-7 5-6-5-6 5z" />
    <path d="M10 14h6M10 25h6M10 36h6" className="who" />
    <path d="m23 14 3 3 7-7M23 25l3 3 7-7M23 36l3 3 7-7" className="ticks" />
  </svg>
);

export function Parts({ net }: { net: Net }) {
  const [off, setOff] = useState<Off | null>(null);
  return (
    <section className="wrap parts" data-off={off ?? "nothing"}>
      <div className="switches">
        <h2>How the parts fit together</h2>
        <p>
          People sign receipts for each other. A contract that belongs to nobody turns a missing receipt into a payment.
          An honest order needs only three transactions.
        </p>
        <h3>Switch something off</h3>
        <div role="group" aria-label="Switch something off">
          {(Object.keys(OFF) as Off[]).map((k) => <button key={k} aria-pressed={off === k} onClick={() => setOff(off === k ? null : k)}>{OFF[k][0]}</button>)}
        </div>
        <p className="answer" aria-live="polite">{off ? OFF[off][1] : "Choose a part, and see what still works without it."}</p>
      </div>
      <div className="map">
        <ol className="hands">
          {PEOPLE.map(([place, name], k) => (
            <Fragment key={place}>
              {k > 0 && <li className="signed"><Slip /><Sign of="codes" /></li>}
              <li className={`hand ${place}`}><Mark place={place} /><b>{name}</b></li>
            </Fragment>
          ))}
        </ol>
        <p className="free"><b>At every handover</b> the seal, the taker and the giver sign a receipt. It stays off the chain unless there is a dispute, so it costs nothing.</p>
        <div className="way relay"><i /><p><b>Our relay</b> pays the gas and passes on locked messages</p><i className="arrow" /></div>
        <div className="way wallet"><i /><p><b>Any wallet</b> can send the same receipts</p><i className="arrow" /></div>
        <div className="way read"><i className="arrow up" /><p><b>Every phone</b> reads the contract itself</p><i /></div>
        <div className="onchain">
          <h3>{net.name}</h3>
          <dl>
            <div><dt>Baton</dt><dd>Holds the money and decides who pays</dd></div>
            <div><dt>Pools</dt><dd>People put money behind a carrier</dd></div>
            <div><dt>Passkeys</dt><dd>Wallets that open with a fingerprint</dd></div>
            <div><dt>Test rupee</dt><dd>Play money that a signature can pay with</dd></div>
          </dl>
        </div>
      </div>
    </section>
  );
}
