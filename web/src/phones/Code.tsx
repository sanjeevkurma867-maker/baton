import encodeQR from "qr";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Gray } from "../../../shared/seal/find.ts";
import { watch, type Watching } from "../seal/camera.ts";
import { useWords } from "../useWords.tsx";
import type { Sentence } from "../words.ts";

/** A QR code drawn as one crisp shape, so it prints cleanly at any size. `screen` packs more into it,
 *  because a code on a screen is never torn or dirty. */
export function Code({ text, label, screen = false }: { text: string; label: string; screen?: boolean }) {
  const { path, size } = useMemo(() => {
    const rows = encodeQR(text, "raw", { border: 2, ecc: screen ? "low" : "medium" });
    let d = "";
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        let n = 0;
        while (row[x + n]) n++;
        if (n) d += `M${x} ${y}h${n}v1h-${n}z`;
        x += n;
      }
    });
    return { path: d, size: rows.length };
  }, [text, screen]);
  return (
    <svg className="code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} data-text={text} shapeRendering="crispEdges">
      <path d={`M0 0h${size}v${size}H0z`} fill="#fff" /><path d={path} fill="#0f1f19" />
    </svg>
  );
}

/** One small picture after another, until the other phone has them all. */
export function MovingCode({ codes, label }: { codes: string[]; label: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (codes.length < 2) return;
    const timer = setInterval(() => setI((n) => n + 1), 450);
    return () => clearInterval(timer);
  }, [codes.length]);
  return (
    <div className="moving">
      <Code text={codes[i % codes.length]} label={label} screen />
      {codes.length > 1 && <p aria-hidden="true">{codes.map((c, k) => <i key={c} className={k === i % codes.length ? "on" : undefined} />)}</p>}
    </div>
  );
}

export const sealIn = (text: string) => /\/s\/([0-9a-f]{32})$/.exec(text.trim())?.[1] ?? null;

/** Shows the rear camera until `read` has what it wants. It says "false" when there is more to come, and
 *  throws a sentence when the code is no good. */
export function Scanner({ hint, read, cancel }: { hint: Sentence; read: (text: string) => unknown; cancel: () => void }) {
  const { t, known } = useWords();
  const video = useRef<HTMLVideoElement>(null);
  const [note, setNote] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [round, setRound] = useState(0);
  const reader = useRef(read);
  reader.current = read;

  useEffect(() => {
    let camera: Watching | null = null;
    let [gone, busy, last] = [false, false, ""];
    void (async () => {
      const { decodeQR } = await import("qr/decode.js");
      const look = ({ data, width, height }: Gray): string => {
        try {
          return decodeQR({ data, width, height }, { format: "I420" });
        } catch {
          return ""; // no code in this picture
        }
      };
      camera = await watch(video.current!, (img) => {
        if (busy) return;
        const text = look(img);
        // The same code stays in the picture for a while, and one answer is enough.
        if (!text || text === last) return;
        [last, busy] = [text, true];
        void Promise.resolve().then(() => reader.current(text)).then((done) => {
          if (gone) return;
          setNote(null);
          if (done === false) return;
          camera?.pause();
          navigator.vibrate?.(60);
        }, (e: Error) => {
          if (!gone) setNote(e.message);
        }).finally(() => { busy = false; });
      });
      if (gone) camera.stop();
    })().catch(() => {
      if (gone) return;
      setNote("The camera is not available. Allow it in your browser, or use your phone's camera app." satisfies Sentence);
      setDark(true);
    });
    return () => {
      gone = true;
      camera?.stop();
    };
  }, [round]);
  const again = () => {
    setNote(null);
    setDark(false);
    setRound(round + 1);
  };

  return (
    <div className="scanner">
      <div className="finder" hidden={dark}><video ref={video} playsInline muted /><span className="aim" /></div>
      <p aria-live="polite" className={note ? "oops" : undefined}>{note ? known(note) : t(hint)}</p>
      {dark && <button className="go" onClick={again}>{t("Try again")}</button>}
      <button className="go quiet" onClick={cancel}>{t(dark ? "Go back" : "Stop scanning")}</button>
    </div>
  );
}
