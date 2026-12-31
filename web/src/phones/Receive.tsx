import { Signature } from "lucide-react";
import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { explain } from "../../../shared/chain.ts";
import { CONTENTS } from "../../../shared/protocol.ts";
import { Tick } from "../marks.tsx";
import { Icon } from "../ui.tsx";
import { useWords } from "../useWords.tsx";
import type { Sentence } from "../words.ts";
import { Act, PhotoInput } from "./parts.tsx";
import type { Look, Player, Seal } from "./player.ts";
import { sealFrom, type Room } from "./room.ts";
import { SealInput } from "./Sell.tsx";

const INSIDE: [number, Sentence][] = [
  [CONTENTS.match, "The right item"], [CONTENTS.wrong, "The wrong item"], [CONTENTS.notOpened, "I will open it later"],
];

/** Taking the box from somebody. `collect` is a courier who takes a return and closes the box again. */
export function Receive({ me, room, scanned, used, collect = false }: {
  me: Player; room: Room; scanned: Hex | null; used: () => void; collect?: boolean;
}) {
  const { t, known } = useWords();
  const { holder, item, terms, alone, closed } = room;
  const asksInside = me.role === "buyer" || (me.role === "seller" && room.goingBack);
  const [matches, setMatches] = useState(false);
  const [look, setLook] = useState<Look | null>(null);
  const packed = collect ? terms!.weight : room.packed;
  const [typed, setTyped] = useState("");
  const [grams, setGrams] = useState("");
  const [contents, setContents] = useState<number | null>(collect ? CONTENTS.match : asksInside ? null : CONTENTS.notOpened);
  const [failed, setFailed] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [why, setWhy] = useState<Sentence>("the seal was torn");
  const [gave, setGave] = useState(false);
  const [notes, setNotes] = useState(terms!.cash);
  const touch = async (seal: Seal | null, found?: Sentence) => {
    setFailed(null);
    if (found) setWhy(found);
    try {
      setLook(await me.look(seal));
    } catch (e) {
      setFailed(explain(e));
    }
  };
  // Judge the weight once they stop typing, not after the first digit.
  useEffect(() => {
    const timer = setTimeout(() => setGrams(typed), typed ? 600 : 0);
    return () => clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    if (!scanned || (collect && !matches)) return;
    used();
    void touch({ key: sealFrom(scanned) });
    // Only a new scan should trigger this.
  }, [scanned, matches]); // eslint-disable-line

  if (collect && !matches) {
    return (
      <>
        <h1>{t("The buyer wants to return it")}</h1>
        <p>{t("Open the box and check the item before you sign. If you sign for a brick, you are responsible for a phone.")}</p>
        <p className="item"><b>{item!.product}</b>{t("Serial number")} {item!.serial}</p>
        <button className="go" onClick={() => setMatches(true)}>{t("It matches")}</button>
        <Act className="go quiet" run={() => me.refuse("the serial number does not match")}>{t("It does not match")}</Act>
      </>
    );
  }
  if (!look) {
    return (
      <>
        <h1>{collect ? t("Close it with a new seal") : t("The {holder} has a box for you", { holder })}</h1>
        <p>{t(collect
          ? "Put the item back, close the box and stick a new seal across the opening."
          : "Check the seal before you accept it. If you sign for a bad one, you pay for it.")}</p>
        <SealInput want={collect ? null : room.want} got={(seal) => touch(seal)} torn={collect ? undefined : (found) => touch(null, found)} />
        {failed && <p className="oops">{known(failed)}</p>}
      </>
    );
  }

  const n = Number(grams);
  const fits = !!grams && me.weightFits(n);
  const good = look.whole && fits;
  const wrong = contents === CONTENTS.wrong;
  const pays = me.owesCash && !wrong;
  return (
    <>
      <h1>{t(!look.whole ? "Do not accept this box" : good || !grams ? "The seal is whole" : "The weight is wrong")}</h1>
      <ul className="checks">
        <li><Tick ok={look.whole} /><span>{t("Seal")}</span><b>{t(look.whole ? "Signed" : look.tap === "0x" ? "Not good" : "Wrong key")}</b></li>
        <li>
          {grams ? <Tick ok={fits} /> : <span className="tick wait" />}<span>{t("Weight")}</span>
          <b><input className="grams" aria-label={t("Weight in grams")} inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))} /> {t("g")}</b>
        </li>
      </ul>
      {look.whole && !typed && (
        <p>
          {t("Put the box on a scale and type what it says.")}{" "}
          <button className="linkish" onClick={() => { setTyped(String(packed)); setGrams(String(packed)); }}>{t("No scale? Use the packed weight")}</button>
        </p>
      )}
      {good && asksInside && (
        <fieldset>
          <legend>{t("Open it now, while the {holder} is here. What is inside?", { holder })}</legend>
          {INSIDE.map(([v, name]) => (
            <label key={v} className="pick"><input type="radio" name="inside" checked={contents === v} onChange={() => setContents(v)} />{t(name)}</label>
          ))}
          {contents === CONTENTS.notOpened && <p className="small">{t("If it turns out to be wrong later, only the panel can help you.")}</p>}
        </fieldset>
      )}
      {good && pays && contents !== null && (
        <label className="pick"><input type="checkbox" checked={gave} onChange={(e) => setGave(e.target.checked)} />{t("I gave the {holder} ₹20,000 in cash", { holder })}</label>
      )}
      {good && collect && terms!.cash && (
        <fieldset>
          <legend>{t("How does the buyer get ₹20,000 back?")}</legend>
          <label className="pick"><input type="radio" name="back" checked={notes} onChange={() => setNotes(true)} />{t("In cash, from me")}</label>
          <label className="pick"><input type="radio" name="back" checked={!notes} onChange={() => setNotes(false)} />{t("From the contract")}</label>
          {notes && <p className="small">{t("The contract puts ₹20,000 back into your bond.")}</p>}
        </fieldset>
      )}
      {/* A photo is too big for a code, so there is none without internet. */}
      {good && !alone && !closed && <PhotoInput label={asksInside ? "Add a photo of the item" : "Add a photo of the box"} photo={photo} set={setPhoto} />}
      {look.whole && !grams ? null : good
        ? (
          <Act disabled={contents === null || (pays && !gave)} run={() => me.receive(look, n, contents!, { jpeg: photo ?? undefined, notes })}>
            <Icon of={Signature} />{t(wrong ? "Sign: this is the wrong item" : "Sign: I have it, in good condition")}
          </Act>
        )
        : <p>{t("If you do not sign, the {holder} is still responsible.", { holder })}</p>}
      <Act
        className="go quiet"
        run={async () => {
          await me.refuse(!look.whole ? (look.tap === "0x" ? why : "it was not the right seal") : grams && !fits ? "the weight was wrong" : "they changed their mind");
          setLook(null);
        }}
      >
        {t("Do not accept")}
      </Act>
    </>
  );
}
