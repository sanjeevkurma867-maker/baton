// What the pages about carriers and the phones at the table both show.
import { useEffect, useRef, useState } from "react";
import type { Address } from "viem";
import type { Account, Pool } from "../../../shared/chain.ts";
import { showRupees } from "../../../shared/protocol.ts";
import { debt, ifLost, later } from "../backing.ts";
import { Code } from "../phones/Code.tsx";
import { loadName, saveName } from "../phones/device.ts";
import { Act } from "../phones/parts.tsx";
import { PRICE } from "../story/world.ts";
import { useWords } from "../useWords.tsx";
import { invitation, useOrigin } from "./use.ts";

/** A little picture that is always the same for one address, because nobody can compare two addresses. */
export function Face({ of }: { of: string }) {
  const bits = BigInt(of.toLowerCase());
  const on = (k: number) => ((bits >> BigInt(k * 3)) & 1n) === 1n;
  const two = (bits >> 70n) % 3n;
  let d = "";
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (on(y * 3 + (x < 3 ? x : 4 - x))) d += `M${x} ${y}h1v1h-1z`;
  return (
    <svg className={`face tone${two}`} viewBox="-1.5 -1.5 8 8" aria-hidden="true" shapeRendering="crispEdges"><path d={d} /></svg>
  );
}

/** Whose money is behind a carrier, and how much of it one lost parcel would take. The loss eats from the
 *  left, because the carrier's own part goes first. */
export function Pile({ account, pool }: { account: Account; pool: Pool | null }) {
  const { t } = useWords();
  const { own, theirs } = pool ?? { own: account.bond, theirs: 0n };
  const all = own + theirs;
  const part = (n: bigint) => `${Number((n * 1_000n) / (all || 1n)) / 10}%`;
  const lost = ifLost({ own, theirs }, PRICE);
  return (
    <div className="behind">
      <p className="sum">{showRupees(all)}</p>
      <div className="pile" aria-hidden="true">
        <i className="own" style={{ width: part(own) }} /><i className="theirs" style={{ width: part(theirs) }} />
      </div>
      {all >= PRICE && <div className="loss" aria-hidden="true" style={{ width: part(PRICE) }} />}
      {all < PRICE ? <p className="small">{t("This is not enough for a ₹20,000 parcel yet.")}</p> : (
        <p className="losing">
          {!pool ? t("If a ₹20,000 parcel gets lost, the carrier pays for all of it.")
            : lost.theirs ? t("If a ₹20,000 parcel gets lost, the carrier loses {own} first, and then the backers lose {theirs}.", { own: showRupees(lost.own), theirs: showRupees(lost.theirs) })
              : t("If a ₹20,000 parcel gets lost, the carrier's own part pays for it, and the backers lose nothing.")}
        </p>
      )}
      <dl>
        <div><dt><i className="own" />{t("The carrier's own money")}</dt><dd>{showRupees(own)}</dd></div>
        {pool && <div><dt><i className="theirs" />{t("From people who trust them")}</dt><dd>{showRupees(theirs)}</dd></div>}
        <div><dt>{t("Covering parcels right now")}</dt><dd>{showRupees(account.locked)}</dd></div>
      </dl>
      {pool && debt(pool) > 0n && (
        <p className="oops">{t("After a loss, the carrier still owes the backers {money}.", { money: showRupees(debt(pool)) })}</p>
      )}
    </div>
  );
}

const fine = (n: bigint) => `₹${(n / 1_000_000n).toLocaleString("en-IN")}.${String(n % 1_000_000n).padStart(6, "0")}`;

/** A sum that earns rent every second. It is counted on here between two looks at the chain. */
export function Growing({ value, rent, read }: { value: bigint; rent: number; read: number }) {
  const shown = useRef(0n);
  const [, beat] = useState(0);
  useEffect(() => {
    if (!rent) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setInterval(() => beat((n) => n + 1), calm ? 1_000 : 100);
    return () => clearInterval(timer);
  }, [rent]);
  const now = later(value, rent, Date.now() - read);
  // Clocks differ a little, and a sum that only grows should not seem to shrink. A real loss is much larger.
  shown.current = shown.current > now && shown.current - now < 20_000n ? shown.current : now;
  return <p className="sum fine">{fine(shown.current)}</p>;
}

/** Under a code for other phones: what they need to open it. On a public address they need nothing. */
export function Reach({ origin }: { origin: string | null }) {
  const { t } = useWords();
  if (origin === location.origin) return null;
  return origin ? <p className="small">{t("The phone has to be on the same Wi-Fi as this computer.")}</p>
    : <p className="oops" role="alert">{t("This computer is not on Wi-Fi, so other phones cannot open this code yet.")}</p>;
}

/** The code and the link that bring people to a carrier. */
export function Invite({ pool }: { pool: Address }) {
  const { t } = useWords();
  const origin = useOrigin();
  const [name, setName] = useState(loadName);
  const link = invitation(origin ?? location.origin, pool, name);
  const send = () => navigator.share({ url: link }).catch((e: Error) => {
    if (e.name !== "AbortError") throw e;
  });
  return (
    <>
      <div className="joincode"><Code text={link} label={t("Code for people who want to stand behind you")} /></div>
      <Reach origin={origin} />
      <p>{t("They scan it with their phone and put in play money.")}</p>
      <label>
        {t("Your name, if you want them to see it")}
        <input value={name} maxLength={24} autoComplete="given-name" onChange={(e) => { setName(e.target.value); saveName(e.target.value); }} />
      </label>
      <p className="small">{t("The name is only in the link. It never goes to the blockchain.")}</p>
      {"share" in navigator && <Act className="go quiet" run={send}>{t("Send the link")}</Act>}
      <p className="small"><a href={invitation(location.origin, pool, name)} target="_blank" rel="noreferrer">{t("Open the link on this device")}</a></p>
    </>
  );
}
