// The four places, the parcel and the baton. The pictures come from scripts/studio.
import type { Box as BoxState } from "./story/stories.ts";
import type { Place } from "./story/world.ts";

const PICTURE: Record<Place, string> = { seller: "shop", warehouse: "warehouse", courier: "van", buyer: "house" };

/** Each picture comes in two sizes, and `sizes` says how wide it is on the page. Most of the time the small one is enough. */
export const Mark = ({ place, sizes = "(max-width: 760px) 30vw, 240px" }: { place: Place; sizes?: string }) => {
  const file = `/art/${PICTURE[place]}`;
  return <img className={`mark ${place}`} src={`${file}.webp`} srcSet={`${file}-half.webp 480w, ${file}.webp 960w`} sizes={sizes} width={960} height={860} alt="" decoding="async" loading="lazy" />;
};

const insideName = { phone: "The phone", brick: "A brick", fake: "A fake", nothing: "Nothing", closed: "" } as const;
/** What is wrong with the seal, when something is. */
const sealName: Partial<Record<BoxState["seal"], string>> = { broken: "Seal opened", photo: "Photo of a seal", wrong: "Another seal" };
export type Seen = Pick<BoxState, "seal"> & { inside: BoxState["inside"] | "closed" };

const parcel = ({ inside, seal }: Seen) => {
  const file = `/art/parcel-${inside}${seal === "broken" ? "-torn" : ""}`;
  return { src: `${file}.webp`, srcSet: `${file}-half.webp 280w, ${file}.webp 560w`, sizes: "(max-width: 760px) 80px, 130px" };
};
/** Fetches pictures before they are needed. Otherwise the box is gone for a moment, just when something happens to it. */
export const fetchBoxes = (boxes: Seen[]) => {
  for (const box of boxes) {
    const { srcSet, sizes } = parcel(box);
    Object.assign(new Image(), { sizes, srcset: srcSet });
  }
};

/** The parcel, with a window that only the audience can look through. A real one has no window. */
export function BoxArt({ box }: { box: Seen }) {
  const { inside, seal } = box;
  const bad = inside !== "phone" && inside !== "closed";
  return (
    <figure className="boxart">
      <img
        {...parcel(box)} width={560} height={520} decoding="async"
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
