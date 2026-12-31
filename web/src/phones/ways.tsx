// How somebody signs: with a finger, with a key this page keeps, or with a wallet of their own.
import { useEffect, useState } from "react";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { forPool, type Signer } from "../../../shared/passkey.ts";
import type { Net } from "../../../shared/protocol.ts";
import { useWords } from "../useWords.tsx";
import type { Sentence } from "../words.ts";
import type { Own, Way } from "./device.ts";
import { canTouch, fingerAccount, newFinger } from "./finger.ts";
import { connect, hasWallet, walletAccount } from "./wallet.ts";

/** The person who signs. */
export const selfOf = (net: Net, own: Own): Signer | null =>
  own.way === "key" ? privateKeyToAccount(own.secret)
    : own.way === "finger" ? fingerAccount(net.passkeys, own)
      : hasWallet() ? walletAccount(net, own.address) : null;
/** Who they are to everybody else. A carrier may sign for the people who stand behind them. */
export const accountOf = (net: Net, own: Own): Signer | null => {
  const self = selfOf(net, own);
  return self && own.rent !== undefined ? forPool(net.pools, self, own.rent) : self;
};

/** Makes a key of the chosen kind. `what` is the name a phone shows for it. */
export async function newOwn(net: Net, way: Way, what: string): Promise<Own> {
  if (way === "finger") return { way, ...(await newFinger(`Baton (${what})`)) };
  if (way === "key") return { way, secret: generatePrivateKey() };
  const { address } = await connect(net);
  return { way, address };
}

const WAYS: [Way, Sentence, Sentence][] = [
  ["finger", "With my fingerprint or face", "The key stays inside this phone's security chip, so nobody can copy it."],
  ["key", "With a key this page keeps", "The quickest way to try it."],
  ["wallet", "With my own wallet", "Your wallet signs, and the relay still pays the gas."],
];

/** The ways this device offers, and the one chosen. Null for a moment, until we know if it can read a finger. */
export function useWays() {
  const [touch, setTouch] = useState<boolean | null>(null);
  const [way, set] = useState<Way>("key");
  useEffect(() => {
    void canTouch().then((yes) => {
      setTouch(yes);
      if (yes) set("finger");
    });
  }, []);
  return touch === null ? null : { way, set, list: WAYS.filter(([w]) => w === "key" || (w === "finger" ? touch : hasWallet())) };
}

export function Ways({ choice: { way, set, list } }: { choice: NonNullable<ReturnType<typeof useWays>> }) {
  const { t } = useWords();
  if (list.length === 1) return <p className="small">{t("This phone makes a key for you and keeps it. You do not need a wallet.")}</p>;
  return (
    <fieldset>
      <legend>{t("How do you want to sign?")}</legend>
      {list.map(([w, name, why]) => (
        <label key={w} className="pick two">
          <input type="radio" name="way" checked={way === w} onChange={() => set(w)} />
          <span><b>{t(name)}</b>{t(why)}</span>
        </label>
      ))}
    </fieldset>
  );
}
