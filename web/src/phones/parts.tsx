// Small pieces that the phone's screens share.
import { Camera } from "lucide-react";
import { createContext, use, useState, type ReactNode } from "react";
import { explain } from "../../../shared/chain.ts";
import { NoRelay } from "../api.ts";
import { Icon } from "../ui.tsx";
import { useWords } from "../useWords.tsx";
import type { Sentence } from "../words.ts";
import { shrink } from "./photo.ts";

/** What to do when the relay is gone: let this person's own wallet send things. */
export const GoAlone = createContext<(() => void) | null>(null);

export const clock = (t: number) => new Date(t * 1000).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });

/** A length of time in words, such as "3 min 20 s". */
export function useSpan() {
  const { t } = useWords();
  return (seconds: number) => {
    const s = Math.max(0, Math.floor(seconds));
    const [min, sec] = [Math.floor(s / 60), s % 60];
    return min && sec ? t("{min} min {sec} s", { min, sec }) : min ? t("{min} min", { min }) : t("{sec} s", { sec });
  };
}

/** A button that shows it is working and says so in words if it fails. */
export function Act({ run, children, className = "go", disabled }: {
  run: () => Promise<unknown>; children: ReactNode; className?: string; disabled?: boolean;
}) {
  const { t, known } = useWords();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  const goAlone = use(GoAlone);
  const press = async () => {
    setBusy(true);
    setFailed(null);
    setStuck(false);
    try {
      await run();
    } catch (e) {
      setFailed(explain(e));
      setStuck(e instanceof NoRelay);
    }
    setBusy(false);
  };
  return (
    <>
      <button className={className} disabled={disabled || busy} aria-busy={busy} onClick={press}>
        {busy && className.startsWith("go") ? t("One moment") : children}
      </button>
      {failed && <p className="oops" role="alert">{known(failed)}</p>}
      {stuck && goAlone && (
        <button className="go quiet" onClick={() => { goAlone(); void press(); }}>{t("Send it from my own wallet")}</button>
      )}
    </>
  );
}

export const Shot = ({ src, alt }: { src: string; alt: string }) => <img className="shot" src={src} alt={alt} />;

export function PhotoInput({ label, photo, set, alone = false }: {
  label: Sentence; photo: string | null; set: (jpeg: string | null) => void; alone?: boolean;
}) {
  const { t, known } = useWords();
  const [failed, setFailed] = useState<string | null>(null);
  const take = async (file?: File) => {
    if (!file) return;
    setFailed(null);
    await shrink(file).then(set, (e) => setFailed(explain(e)));
  };
  return (
    <div className="photo">
      {photo && <Shot src={`data:image/jpeg;base64,${photo}`} alt={t("The photo you took")} />}
      <label className="pick">
        <input type="file" accept="image/*" capture="environment" onChange={(e) => take(e.target.files?.[0])} />
        <Icon of={Camera} />{t(photo ? "Take it again" : label)}
      </label>
      {photo && <p className="small">{t(alone ? "You sign this photo too, so nobody can swap it later." : "Both of you sign this photo too, so nobody can swap it later.")}</p>}
      {failed && <p className="oops">{known(failed)}</p>}
    </div>
  );
}
