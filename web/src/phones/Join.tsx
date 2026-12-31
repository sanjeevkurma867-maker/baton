import { useEffect, useState } from "react";
import { generatePrivateKey } from "viem/accounts";
import { Mark } from "../marks.tsx";
import { useWords } from "../useWords.ts";
import type { Place } from "../story/world.ts";
import type { Sentence } from "../words.ts";
import { ownFor, type Own, type Way } from "./device.ts";
import { canTouch, newFinger } from "./finger.ts";
import { Act } from "./parts.tsx";
import { ROLES, type Room } from "./room.ts";
import { connect, hasWallet } from "./wallet.ts";

export const ROLE: Record<Place, Sentence> = { seller: "Seller", warehouse: "Warehouse", courier: "Courier", buyer: "Buyer" };

const WAYS: [Way, Sentence, Sentence][] = [
  ["finger", "With my fingerprint or face", "The key stays inside this phone's security chip, so nobody can copy it."],
  ["key", "With a key this page keeps", "The quickest way to try it."],
  ["wallet", "With my own wallet", "Your wallet signs, and the relay still pays the gas."],
];

/** Each person picks who they are and how they sign. */
export function Join({ room, join, back }: { room: Room; join: (role: Place, own: Own) => Promise<void>; back?: () => void }) {
  const { t } = useWords();
  const [touch, setTouch] = useState<boolean | null>(null);
  const [way, setWay] = useState<Way>("key");
  useEffect(() => {
    void canTouch().then((yes) => {
      setTouch(yes);
      if (yes) setWay("finger");
    });
  }, []);
  const ways = WAYS.filter(([w]) => w === "key" || (w === "finger" ? touch : hasWallet()));

  const pick = async (role: Place) => {
    const own = await ownFor(role, way, async (): Promise<Own> => {
      if (way === "finger") return { way, ...(await newFinger(`Baton (${role})`)) };
      if (way === "key") return { way, secret: generatePrivateKey() };
      const { address } = await connect(room.net);
      return { way, address };
    });
    await join(role, own);
  };

  if (touch === null) return <h1>{t("Who are you?")}</h1>;
  return (
    <>
      <h1>{t("Who are you?")}</h1>
      {ways.length > 1 && (
        <fieldset>
          <legend>{t("How do you want to sign?")}</legend>
          {ways.map(([w, name, why]) => (
            <label key={w} className="pick two">
              <input type="radio" name="way" checked={way === w} onChange={() => setWay(w)} />
              <span><b>{t(name)}</b>{t(why)}</span>
            </label>
          ))}
        </fieldset>
      )}
      {ways.length === 1 && <p>{t("This phone makes a key for you and keeps it. You do not need a wallet.")}</p>}
      <div className="roles">
        {ROLES.map((r) => (
          <Act key={r} className="role" disabled={!!room.people[r]} run={() => pick(r)}>
            <Mark place={r} /><b>{t(ROLE[r])}</b>{room.people[r] && <span>{t("Taken")}</span>}
          </Act>
        ))}
      </div>
      {back && <button className="back" onClick={back}>{t("Go back")}</button>}
    </>
  );
}
