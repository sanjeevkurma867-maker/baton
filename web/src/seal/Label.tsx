import { ArrowLeft, Printer } from "lucide-react";
import { LABEL } from "../../../shared/seal/find.ts";
import { backTo, cameFrom } from "../places.ts";
import { Icon } from "../ui.tsx";

const [WIDE, HIGH, TOP] = [84, 92, 17];
const LEFT = (WIDE - LABEL.side) / 2;
const INNER = LABEL.side * (1 - 2 * LABEL.ring);

/** One label, drawn in millimetres. The phone only needs the black square and white paper around it. */
export function SealLabel() {
  const [x, y, s] = [LEFT + LABEL.side * LABEL.ring, TOP + LABEL.side * LABEL.ring, INNER];
  const middle = TOP + LABEL.side / 2;
  return (
    <svg className="seallabel" viewBox={`0 0 ${WIDE} ${HIGH}`} role="img" aria-label="A label with an empty black square">
      <rect x="0.2" y="0.2" width={WIDE - 0.4} height={HIGH - 0.4} fill="#fff" stroke="#999" strokeWidth="0.2" strokeDasharray="1.5 1.5" />
      <path fill="#000" fillRule="evenodd" d={`M${LEFT} ${TOP}h${LABEL.side}v${LABEL.side}h-${LABEL.side}zM${x} ${y}v${s}h${s}v-${s}z`} />
      <text x={WIDE / 2} y="8.6" fontSize="6.4" fontWeight="800" textAnchor="middle">Baton seal</text>
      {[2, WIDE - 8].map((from) => <path key={from} d={`M${from} ${middle}h6`} stroke="#000" strokeWidth="0.6" strokeDasharray="1.4 1" />)}
      <g fontSize="3.1">
        <text x="5" y="75">1  Stick this on so the box opens along the dashed line.</text>
        <text x="5" y="80">2  Drop a pinch of mustard seeds in the square.</text>
        <text x="5" y="85">3  Cover the square with clear tape and scan it.</text>
      </g>
    </svg>
  );
}

/** A page of labels to print. */
export const LabelSheet = () => (
  <section className="sheet">
    <div className="banner field glow sheetbar">
      <div className="wrap">
        <div className="text">
          <a className="back" href={cameFrom() ?? "#/seal"} onClick={backTo}><Icon of={ArrowLeft} />Go back</a>
          <h1>Labels for the seal</h1>
          <p className="lead">Plain paper and a glue stick are fine. Leave the white edge on when you cut them out.</p>
          <button className="go" onClick={() => print()}><Icon of={Printer} />Print six labels</button>
        </div>
      </div>
    </div>
    <div className="labels">{[0, 1, 2, 3, 4, 5].map((k) => <SealLabel key={k} />)}</div>
  </section>
);
