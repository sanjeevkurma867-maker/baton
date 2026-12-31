import { QrCode, ScanLine } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { Want, Why } from "../../../shared/seal/session.ts";
import { Tick } from "../marks.tsx";
import { SealCamera } from "../seal/SealCamera.tsx";
import { Icon } from "../ui.tsx";
import { useWords } from "../useWords.tsx";
import { oops, type Sentence } from "../words.ts";
import { Scanner, sealIn } from "./Code.tsx";
import { canWatch } from "../seal/camera.ts";
import { loadDraft, loadTable, saveDraft, type Draft } from "./device.ts";
import { Act } from "./parts.tsx";
import type { Player, Seal } from "./player.ts";
import { sealFrom } from "./room.ts";

const FOUND: Record<Why, Sentence> = {
  few: "the seal could not be read", flat: "the seal was only a photo", moved: "the seeds in the seal had moved",
  cut: "the seal had been cut", other: "it was not the right seal",
};

/** Makes a seal when there is none to look for, and otherwise checks the one on the box. */
export function SealInput({ want, got, torn }: { want: Want[] | null; got: (seal: Seal) => void; torn?: (why: Sentence) => void }) {
  const { t } = useWords();
  const [using, setUsing] = useState<"seeds" | "code" | null>(null);
  const [read, setRead] = useState<Seal | null>(null);
  const table = loadTable();
  const here = table && location.hash.includes(table.room) ? table.seals : null;
  const code = (seed: string) => got({ key: sealFrom(seed as Hex) });
  const close = () => setUsing(null);

  if (read) {
    return (
      <>
        <h2>{t("Now run a finger over it")}</h2>
        <p>{t("You should feel every seed, and no cut in the tape. A camera cannot tell a raised print from real seeds, and you can.")}</p>
        <button className="go" onClick={() => got(read)}>{t("It feels right")}</button>
        <button className="go quiet" onClick={() => torn?.("the seal did not feel right")}>{t("Something is wrong")}</button>
      </>
    );
  }
  if (using === "seeds") {
    return (
      <SealCamera
        want={want} cancel={close} refuse={torn && ((why) => torn(FOUND[why]))}
        done={({ key, mark }) => {
          const seal = { key: privateKeyToAccount(key), mark };
          if (want) setRead(seal);
          else got(seal);
        }}
      />
    );
  }
  if (using === "code") {
    return (
      <Scanner
        hint="Point the camera at the seal." cancel={close}
        read={(text) => {
          const seed = sealIn(text);
          if (!seed) throw oops("That code is not a Baton seal.");
          code(`0x${seed}`);
        }}
      />
    );
  }
  const seeds = !want || want.length > 0;
  return (
    <>
      {seeds && <button className="go" onClick={() => setUsing("seeds")}><Icon of={ScanLine} />{t(want ? "Check the seal" : "Make a seal with mustard seeds")}</button>}
      {(!want || !seeds) && (canWatch()
        ? <button className={seeds ? "go quiet" : "go"} onClick={() => setUsing("code")}><Icon of={QrCode} />{t(want ? "Scan the seal" : "Use a printed code instead")}</button>
        : <p>{t(want
          ? "Scan the seal: open your camera app and point it at the code. It brings you back here."
          : "To use a printed code instead, open your camera app and point it at the code. It brings you back here.")}</p>)}
      {torn && <button className="go quiet" onClick={() => torn("the seal was torn")}>{t("It is torn")}</button>}
      {here && (!want || !seeds) && (
        <p className="small">
          {t("This computer made the codes, so it can stand in for the camera.")}{" "}
          <button className="linkish" onClick={() => code(here[0])}>{t("Use the box code")}</button>{" "}
          <button className="linkish" onClick={() => code(here[1])}>{t("Use the return code")}</button>
        </p>
      )}
    </>
  );
}

export function Sell({ me, scanned, used, records }: { me: Player; scanned: Hex | null; used: () => void; records: ReactNode }) {
  const { t } = useWords();
  const [draft, setDraft] = useState(loadDraft);
  const { product, serial, grams, minutes, cash } = draft;
  const [seal, setSeal] = useState<Seal | null>(null);
  const set = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }));
  useEffect(() => saveDraft(draft), [draft]);
  useEffect(() => {
    if (!scanned) return;
    setSeal({ key: sealFrom(scanned) });
    used();
  }, [scanned, used]);
  const n = Number(grams);
  const ready = product.trim() && serial.trim() && n > 0 && n < 1e6 && seal;
  return (
    <>
      <h1>{t("Pack the box")}</h1>
      <label>{t("What is it?")}<input value={product} maxLength={80} onChange={(e) => set({ product: e.target.value })} /></label>
      <label>{t("Serial number")}<input value={serial} maxLength={60} onChange={(e) => set({ serial: e.target.value })} /></label>
      <label>{t("Weight when closed, in grams")}<input inputMode="numeric" value={grams} onChange={(e) => set({ grams: e.target.value.replace(/\D/g, "") })} /></label>
      <label>{t("Deliver within")}
        <select value={minutes} onChange={(e) => set({ minutes: Number(e.target.value) })}>
          {[2, 5, 15, 60].map((m) => <option key={m} value={m}>{t("{min} minutes", { min: m })}</option>)}
        </select>
      </label>
      <fieldset>
        <legend>{t("How does the buyer pay?")}</legend>
        <label className="pick"><input type="radio" name="cash" checked={!cash} onChange={() => set({ cash: false })} />{t("Now, into the contract")}</label>
        <label className="pick"><input type="radio" name="cash" checked={cash} onChange={() => set({ cash: true })} />{t("In cash, at the door")}</label>
      </fieldset>
      {seal
        ? <p className="got"><Tick ok />{t("The phone knows this seal.")} <button className="linkish" onClick={() => setSeal(null)}>{t("Use another")}</button></p>
        : <><p>{t("Close the box and stick a seal across the opening.")}</p><SealInput want={null} got={setSeal} /></>}
      {records}
      <Act disabled={!ready} run={() => me.sell({ product: product.trim(), serial: serial.trim(), grams: n, seal: seal!, minutes, cash })}>
        {t("Offer it for ₹20,000")}
      </Act>
    </>
  );
}
