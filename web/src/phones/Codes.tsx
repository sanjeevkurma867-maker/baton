import { ScanQrCode, WifiOff } from "lucide-react";
import { useRef, useState } from "react";
import { Tick } from "../marks.tsx";
import { Icon } from "../ui.tsx";
import { useWords } from "../useWords.tsx";
import { oops, type Line, type Sentence } from "../words.ts";
import { MovingCode, Scanner } from "./Code.tsx";
import { canWatch } from "../seal/camera.ts";
import type { Player } from "./player.ts";
import type { Room } from "./room.ts";
import { Reel } from "./slip.ts";

/** Hands the box over with no internet: the two phones look at each other's codes. */
export function Codes({ me, room }: { me: Player; room: Room }) {
  const { t, line } = useWords();
  const [scanning, setScanning] = useState(false);
  const [read, setRead] = useState<Sentence | null>(null);
  const reel = useRef(new Reel());
  const [got, setGot] = useState(0);
  const away = room.alone || room.closed;
  const codes = room.codeFor(me.role);
  const { offer, holder } = room;
  if (!room.id || !room.onchain || room.onchain.state === "None") return null;

  const signed = !!offer && room.roleOf(offer.h.to) === me.role;
  const last = room.receipts.findLast((x) => [x.h.from, x.h.to].some((a) => room.roleOf(a) === me.role));
  const gave = last && holder !== me.role && room.roleOf(last.h.from) === me.role;
  const say: Line = signed ? ["Show this to the {who}. When the {who} has signed, scan that phone.", { who: holder }]
    : gave ? ["Show this to the {who}. It says that the box is theirs now.", { who: room.roleOf(last.h.to)! }]
      : holder === me.role ? "Whoever takes the box scans this first. When they have signed, scan their phone."
        : "Are you taking the box? First scan the phone of the person who has it.";
  // What was read last, for as long as it still says what to do.
  const checks = read === "Read. Now check the box and sign.";
  const news = checks ? !signed && room.next === me.role && read
    : read === "Read. Look at what they found, and sign." ? !!offer && holder === me.role && read : read;
  const scan = async (text: string) => {
    const all = reel.current.add(text);
    setGot(reel.current.got);
    if (!all) return false;
    const had = room.holder === me.role;
    const kind = await room.readCode(all);
    const waits = room.offer && room.roleOf(room.offer.h.to) === me.role;
    // They have not signed yet, so their phone still shows what it showed before. Keep looking.
    if (kind === "receipt" && (waits || (had && room.holder === me.role))) {
      throw oops("That code is an old one. Ask them to show the new one.");
    }
    setRead(kind === "offer" ? "Read. Look at what they found, and sign."
      : room.next === me.role ? "Read. Now check the box and sign." : "Read. This phone has the receipt now.");
    setScanning(false);
  };
  return (
    <details className="seen codes" key={String(away)} open={away}>
      <summary><Icon of={WifiOff} />{t("No internet? Use codes")}</summary>
      {scanning ? (
        <div>
          <Scanner hint={got ? "Keep it there. The code has more than one picture." : "Point the camera at the code on the other phone."} read={scan} cancel={() => setScanning(false)} />
          {reel.current.of > 1 && <p className="reel"><b>{got} / {reel.current.of}</b></p>}
        </div>
      ) : (
        <div>
          {news && <p className="got" role="status"><Tick ok />{t(news)}</p>}
          {!(news && checks) && <p>{line(say)}</p>}
          {codes && <MovingCode codes={codes} label={t("What this phone has signed")} />}
          {canWatch() ? (
            <button
              className={signed || (!codes && !news) ? "go" : "go quiet"}
              onClick={() => { reel.current = new Reel(); setGot(0); setRead(null); setScanning(true); }}
            >
              <Icon of={ScanQrCode} />{t("Scan the other phone")}
            </button>
          ) : <p className="small">{t("This page can only use the camera over https.")}</p>}
        </div>
      )}
    </details>
  );
}
