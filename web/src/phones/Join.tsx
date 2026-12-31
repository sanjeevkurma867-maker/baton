import { Mark } from "../marks.tsx";
import type { Place } from "../story/world.ts";
import { useWords } from "../useWords.tsx";
import type { Sentence } from "../words.ts";
import { ownFor, type Own } from "./device.ts";
import { Act } from "./parts.tsx";
import { ROLES, type Room } from "./room.ts";
import { newOwn, useWays, Ways } from "./ways.tsx";

export const ROLE: Record<Place, Sentence> = { seller: "Seller", warehouse: "Warehouse", courier: "Courier", buyer: "Buyer" };

/** Each person picks who they are and how they sign. */
export function Join({ room, join, back }: { room: Room; join: (role: Place, own: Own) => Promise<void>; back?: () => void }) {
  const { t } = useWords();
  const choice = useWays();
  if (!choice) return <h1>{t("Who are you?")}</h1>;
  const pick = async (role: Place) => join(role, await ownFor(role, choice.way, () => newOwn(room.net, choice.way, role)));
  return (
    <>
      <h1>{t("Who are you?")}</h1>
      <Ways choice={choice} />
      <div className="roles">
        {ROLES.map((r) => (
          <Act key={r} className="role" disabled={!!room.people[r]} run={() => pick(r)}>
            <Mark place={r} /><b>{t(ROLE[r])}</b>{room.people[r] && <span className="pill">{t("Taken")}</span>}
          </Act>
        ))}
      </div>
      {back && <button className="back" onClick={back}>{t("Go back")}</button>}
    </>
  );
}
