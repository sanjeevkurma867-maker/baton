import { Video } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Gray } from "../../../shared/seal/find.ts";
import type { Sealed } from "../../../shared/seal/seal.ts";
import { Session, type Sight, type Want, type Why } from "../../../shared/seal/session.ts";
import { Art, Icon } from "../ui.tsx";
import { useWords } from "../useWords.tsx";
import type { Sentence } from "../words.ts";
import { canWatch, film, watch, type Watching } from "./camera.ts";

/** What went wrong, for the person who packs the box and for the person who takes it. */
const PACKING: Record<Why, [Sentence, Sentence]> = {
  few: ["Add more seeds, or find better light", "About a hundred dark seeds is right. The phone could not see enough of them."],
  flat: ["These are too flat", "A photo is flat too, so nobody could tell them apart. Use mustard seeds or small round tea."],
  moved: ["Something moved", "Press the tape down so the seeds cannot roll, and start again."],
  cut: ["The label is not straight", "Press it flat across the opening, and start again."],
  other: ["It could not be read again", "Wipe the tape, find better light and start again."],
};
const TAKING: Record<Why, [Sentence, Sentence]> = {
  few: ["It could not be read", "Find better light and try again."],
  flat: ["This is a photo of the seal", "Real seeds stand up from the paper. These are flat, so somebody copied the seal."],
  moved: ["Some seeds have moved", "They are not where the packer left them. Somebody may have opened this box."],
  cut: ["The label has been cut", "Its printed lines jump in the middle, so somebody cut it and put it back."],
  other: ["This is not the right seal", "The seeds do not lie the way they did when the box was packed."],
};
export const wordsFor = (why: Why, making: boolean) => (making ? PACKING : TAKING)[why];

const SAY: Record<Exclude<Sight["step"], "stop">, Sentence> = {
  look: "Hold the phone about 20 cm away from the black square.",
  near: "The picture is not sharp. Hold the phone a little further away.",
  far: "The picture is not sharp. Come a little closer.",
  tilt: "Now tilt the phone slowly, left and right.",
  again: "Keep tilting. The phone checks that it can read the seal again.",
  done: "Every seed is where it should be.",
};

/** The printed square and every seed the phone knows, drawn over the picture. */
export function Overlay({ sight, size }: { sight: Sight; size: number }) {
  if (!sight.corners) return null;
  const [a, b] = sight.corners;
  const r = Math.hypot(b.x - a.x, b.y - a.y) * 0.013;
  return (
    <svg className="overlay" viewBox={`0 0 ${size} ${size}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <polygon points={sight.corners.map((p) => `${p.x},${p.y}`).join(" ")} />
      {sight.dots.map((d, k) => <circle key={k} className={d.ok ? undefined : "off"} cx={d.x} cy={d.y} r={d.ok ? r : r * 1.6} />)}
    </svg>
  );
}

/** `example` is what people see until the camera shows something. */
export const Finder = ({ sight, size, example, children }: { sight: Sight | null; size: number; example?: ReactNode; children: ReactNode }) => (
  <div className={`finder ${sight?.step ?? "look"}`}>
    {children}
    {!sight && example}
    {sight && <Overlay sight={sight} size={size} />}
    {!sight?.corners && <span className="aim" />}
    <i style={{ width: `${Math.round((sight?.done ?? 0) * 100)}%` }} />
  </div>
);

/** Learns a new seal when there is none to look for, and otherwise checks one. */
export function SealCamera({ want, done, refuse, cancel }: {
  want: Want[] | null; done: (s: Sealed, last: Sight) => void; refuse?: (why: Why, last: Sight) => void; cancel: () => void;
}) {
  const { t, known } = useWords();
  const video = useRef<HTMLVideoElement>(null);
  const [round, setRound] = useState(0);
  const [sight, setSight] = useState<Sight | null>(null);
  const [size, setSize] = useState(1);
  const [failed, setFailed] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [lamp, setLamp] = useState<((on: boolean) => void) | null>(null);
  const [lit, setLit] = useState(false);
  const live = canWatch();
  const session = useRef<Session>(null);
  const finish = useRef(done);
  finish.current = done;

  /** Says whether it wants another picture. */
  const see = (img: Gray): boolean => {
    const s = session.current!.add(img);
    setSight(s);
    setSize(img.width);
    if (s.step !== "done" && s.step !== "stop") return true;
    navigator.vibrate?.(s.step === "done" ? 60 : [80, 60, 80]);
    // Leave the seeds on the screen for a moment, so people see what the phone saw.
    if (s.step === "done") setTimeout(() => finish.current(s.sealed!, s), 1100);
    return false;
  };

  useEffect(() => {
    session.current = new Session(want);
    setSight(null);
    setFailed(null);
    if (!live) return;
    let camera: Watching | null = null;
    let gone = false;
    watch(video.current!, (img) => { if (!see(img)) camera?.pause(); }).then((c) => {
      camera = c;
      if (gone) return c.stop();
      setLamp(() => c.light ?? null);
    }, (e: Error) => { if (!gone) setFailed(e.message); });
    return () => {
      gone = true;
      camera?.stop();
    };
    // Only a new round starts the camera again.
  }, [round]); // eslint-disable-line

  const read = async (file?: File) => {
    if (!file) return;
    session.current = new Session(want);
    setSight(null);
    setFailed(null);
    setReading(true);
    let ended = false;
    try {
      await film(file, video.current!, (img) => {
        const more = see(img);
        ended = !more;
        return more;
      });
      if (!ended) setFailed("The film is too short or not sharp, or the seal is not all in it. Film it for about five seconds, from about 20 cm away." satisfies Sentence);
    } catch (e) {
      setFailed((e as Error).message);
    } finally {
      setReading(false);
    }
  };

  const stop = sight?.step === "stop" ? wordsFor(sight.why!, !want) : null;
  const example = <figure className="example"><Art of="aim" eager sizes="(max-width: 760px) 90vw, 544px" /><figcaption>{t("It should look like this")}</figcaption></figure>;
  return (
    <div className="sealcam">
      <Finder sight={sight} size={size} example={example}><video ref={video} playsInline muted /></Finder>
      {stop ? (
        <>
          <h2 className="oops">{t(stop[0])}</h2>
          <p>{t(stop[1])}</p>
          <button className="go quiet" onClick={() => setRound(round + 1)}>{t("Look again")}</button>
          {refuse && <button className="go" onClick={() => refuse(sight!.why!, sight!)}>{t("Do not accept")}</button>}
        </>
      ) : failed ? (
        <>
          <p className="oops" role="alert">{known(failed)}</p>
          {live && <button className="go quiet" onClick={() => setRound(round + 1)}>{t("Try again")}</button>}
        </>
      ) : (live || sight || reading) && (
        <p className="say" aria-live="polite">{t(reading && sight?.step !== "done" ? "The phone is looking through your film." : SAY[(sight?.step ?? "look") as keyof typeof SAY])}</p>
      )}
      {/* The phone's own camera app still works when a browser may not use the camera. */}
      {(failed || !live) && !stop && !reading && sight?.step !== "done" && (
        <>
          {live && <h3>{t("Or use your camera app")}</h3>}
          {(live || !failed) && <p>{t("Film the seal for about five seconds, from about 20 cm away, and tilt the phone slowly from side to side while you do.")}</p>}
          <label className={live ? "pick" : "pick main"}>
            <input type="file" accept="video/*" capture="environment" onChange={(e) => read(e.target.files?.[0])} /><Icon of={Video} />{t("Film the seal")}
          </label>
        </>
      )}
      {lamp && !stop && (
        <button className="linkish" onClick={() => { lamp(!lit); setLit(!lit); }}>{t(lit ? "Turn the light off" : "Turn the light on")}</button>
      )}
      <button className="linkish" onClick={cancel}>{t("Go back")}</button>
    </div>
  );
}
