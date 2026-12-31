// The four places, the parcel and the baton. The pictures come from scripts/studio.
import type { Box as BoxState } from "./story/stories.ts";
import type { Place } from "./story/world.ts";

const PICTURE: Record<Place, string> = { seller: "shop", warehouse: "warehouse", courier: "van", buyer: "house" };

export const Mark = ({ place }: { place: Place }) => (
  <img className={`mark ${place}`} src={`/art/${PICTURE[place]}.webp`} width={960} height={860} alt="" decoding="async" />
);

const insideName = { phone: "The phone", brick: "A brick", fake: "A fake", nothing: "Nothing", closed: "" } as const;
/** What is wrong with the seal, when something is. */
const sealName: Partial<Record<BoxState["seal"], string>> = { broken: "Seal opened", photo: "Photo of a seal", wrong: "Another seal" };
export type Seen = Pick<BoxState, "seal"> & { inside: BoxState["inside"] | "closed" };

/** The parcel, with a window that only the audience can look through. A real one has no window. */
export function BoxArt({ box: { inside, seal } }: { box: Seen }) {
  const bad = inside !== "phone" && inside !== "closed";
  return (
    <figure className="boxart">
      <img
        src={`/art/parcel-${inside}${seal === "broken" ? "-torn" : ""}.webp`} width={560} height={520} decoding="async"
        alt={inside === "closed" ? "A closed box" : `Inside the box: ${insideName[inside].toLowerCase()}`}
      />
      {(inside !== "closed" || sealName[seal]) && (
        <figcaption>
          {inside !== "closed" && <span className={bad ? "bad" : undefined}>{insideName[inside]}</span>}
          {sealName[seal] && <span className={seal === "broken" ? "torn" : "bad"}>{sealName[seal]}</span>}
        </figcaption>
      )}
    </figure>
  );
}

export const Tick = ({ ok }: { ok: boolean }) => (
  <svg viewBox="0 0 24 24" className={ok ? "tick ok" : "tick no"} aria-hidden="true">
    {ok ? <path d="m5 12.5 4.5 4.5L19 7" /> : <path d="M6 6l12 12M18 6 6 18" />}
  </svg>
);

export const BatonArt = () => (
  <svg viewBox="0 0 120 34" className="batonart" aria-hidden="true">
    <rect width="120" height="34" rx="17" fill="#f6c217" /><path d="M44 0h32v34H44z" fill="#fff" />
  </svg>
);
