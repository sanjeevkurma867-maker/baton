// The street with the four places, the money and the trail of transactions. Stories and real phones share them.
import { ExternalLink } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { rupees, showRupees } from "../../shared/protocol.ts";
import { BatonArt, BoxArt, Mark } from "./marks.tsx";
import type { Step } from "./story/stories.ts";
import type { Cover, Money, Place } from "./story/world.ts";
import { Icon } from "./ui.tsx";

export const PLACES: Place[] = ["seller", "warehouse", "courier", "buyer"];
export const NAMES: Record<Place, string> = { seller: "Seller", warehouse: "Warehouse", courier: "Courier", buyer: "Buyer" };
export const spot = (n: number) => ({ "--at": n }) as CSSProperties;

type View = { box: Parameters<typeof BoxArt>[0]["box"] & { at: Place }; baton: Step["baton"] };

export function Scene({ step }: { step?: View }) {
  const at = step ? PLACES.indexOf(step.box.at) : 0;
  const holder = step?.baton && step.baton !== "panel" ? PLACES.indexOf(step.baton) : -1;
  return (
    <div className="scene" style={spot(at)}>
      <div className="road" />
      <div className="places">
        {PLACES.map((p, i) => (
          <div key={p} className={i === holder ? "place holds" : "place"}><Mark place={p} /><span>{NAMES[p]}</span></div>
        ))}
      </div>
      {step && holder >= 0 && <div className="tag" style={spot(holder)}><BatonArt /><span>Responsible</span></div>}
      {step?.baton === "panel" && <div className="tag" style={spot(1.5)}><BatonArt /><span>Panel decides</span></div>}
      {step && <div className="mover"><BoxArt box={step.box} /></div>}
    </div>
  );
}

/** A phone lies on the desk, and this is what it shows. */
export const PhoneArt = ({ who, children }: { who: string; children: ReactNode }) => (
  <div className="phone"><div className="glass"><h3>{who}'s phone</h3>{children}</div></div>
);

const purses: [keyof Money, string][] = [
  ["buyer", "Buyer"], ["contract", "Contract"], ["seller", "Seller"], ["warehouse", "Warehouse"], ["courier", "Courier"],
  ["backers", "Backers"], ["funder", "Funder"],
];

/** Where the money went, compared with the moment before the order. It always adds up to zero.
 *  `notes` are banknotes, which only the receipts know about. */
export function Moves({ money, cover, before, notes }: {
  money: Money; cover: Cover; before: Money; notes?: { buyer: bigint; courier: bigint };
}) {
  const rows = purses.flatMap(([k, name]) => {
    const [now, then] = [money[k], before[k]];
    if (now === undefined || then === undefined) return [];
    const row = { name, change: now - then, locked: k === "warehouse" || k === "courier" ? cover[k] : 0n };
    const held = k === "buyer" || k === "courier" ? notes?.[k] : 0n;
    return held ? [row, { name: `${name}, cash`, change: held, locked: 0n }] : [row];
  });
  const panel = -rows.reduce((sum, r) => sum + r.change, 0n);
  if (panel) rows.push({ name: "Panel", change: panel, locked: 0n });
  return (
    <div className="moves">
      <h3>Money since the order began</h3>
      <ul>
        {rows.map(({ name, change, locked }) => {
          const width = Math.min(100, (Number(change < 0n ? -change : change) / Number(rupees(20_000))) * 100);
          return (
            <li key={name} className={change === 0n ? "none" : change > 0n ? "up" : "down"}>
              <span>{name}</span>
              <i aria-hidden="true"><em style={{ width: `${width / 2}%` }} /></i>
              <b>{change !== 0n ? `${change > 0n ? "+" : ""}${showRupees(change)}` : locked ? `${showRupees(locked)} locked` : "No change"}</b>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function Trail({ explorer, txs, receipts }: { explorer: string | null; txs: { hash: string; label: string }[]; receipts: number }) {
  return (
    <details className="trail" open>
      <summary>{txs.length} {txs.length === 1 ? "transaction" : "transactions"}, {receipts} private {receipts === 1 ? "receipt" : "receipts"}</summary>
      <ol>
        {txs.map((t) => (
          <li key={t.hash}>
            {explorer
              ? <a href={`${explorer}/tx/${t.hash}`} target="_blank" rel="noreferrer">{t.label}<Icon of={ExternalLink} /></a>
              : <span>{t.label}</span>}
            <code>{t.hash.slice(0, 10)}</code>
          </li>
        ))}
      </ol>
    </details>
  );
}
