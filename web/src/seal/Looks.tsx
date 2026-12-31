// Three small drawings of what the phone looks at.

const SEEDS = [
  [14, 20], [30, 11], [47, 19], [66, 11], [85, 22], [21, 36], [40, 33], [58, 30], [74, 38], [90, 45], [11, 53], [29, 56],
  [45, 49], [62, 48], [79, 58], [17, 71], [35, 73], [52, 65], [69, 71], [88, 74], [24, 88], [43, 87], [60, 84], [78, 89],
];
const PAIRS = [[1, 13], [10, 12], [4, 18], [16, 22], [5, 7]];

/** The printed square with its seeds, `down` from the top and `to` the side. */
const Square = ({ clip }: { clip?: string }) => (
  <g clipPath={clip}>
    <rect x="38" y="13" width="124" height="124" rx="1.5" fill="#fff" />
    <path fill="#10241c" fillRule="evenodd" d="M42 17h116v116H42zM55 30v90h90V30z" />
    {SEEDS.map(([x, y], k) => <circle key={k} cx={55 + x * 0.9} cy={30 + y * 0.9} r="3.3" fill="#7a4a25" />)}
  </g>
);

export const Pattern = () => (
  <svg viewBox="0 0 200 150" aria-hidden="true">
    <Square />
    <g stroke="#e0a800" strokeWidth="2" fill="#f6c217">
      {PAIRS.map(([a, b]) => {
        const [[x1, y1], [x2, y2]] = [SEEDS[a], SEEDS[b]].map(([x, y]) => [55 + x * 0.9, 30 + y * 0.9]);
        return <g key={a}><path d={`M${x1} ${y1}L${x2} ${y2}`} /><circle cx={x1} cy={y1} r="4.6" /><circle cx={x2} cy={y2} r="4.6" /></g>;
      })}
    </g>
  </svg>
);

/** Two looks at one seed. It covers another place on the paper each time, because it stands above it. */
export const Height = () => (
  <svg viewBox="0 0 200 150" aria-hidden="true">
    <path d="M14 122h172v7H14z" fill="#fff" />
    <path d="M14 121C40 121 44 98 60 98c12 0 16 8 24 5 6-2 10-6 16-6s10 4 16 6c8 3 12-5 24-5 16 0 20 23 46 23" fill="none" stroke="#a9d6c3" strokeWidth="2.5" />
    {[60, 100, 140].map((x) => <circle key={x} cx={x} cy="111" r="10.5" fill="#7a4a25" />)}
    <g stroke="#f6c217" strokeWidth="2.2" strokeDasharray="5 4.5" fill="none"><path d="M45 34 100 101l17 21M155 34l-55 67-17 21" /></g>
    <path d="M83 134v7h34v-7" fill="none" stroke="#f6c217" strokeWidth="2.6" />
    {[[-38, 38], [38, 162]].map(([turn, x]) => (
      <g key={x} transform={`rotate(${turn} ${x} 24)`}><rect x={x - 17} y="15" width="34" height="17" rx="5" fill="#fff" /><circle cx={x} cy="30" r="3.2" fill="#10241c" /></g>
    ))}
  </svg>
);

/** The lower half of the square slipped a little to the side. */
export const Cut = () => (
  <svg viewBox="0 0 200 150" aria-hidden="true">
    <defs>
      <clipPath id="upper"><path d="M0 0h200v74H0z" /></clipPath>
      <clipPath id="lower"><path d="M0 77h200v80H0z" /></clipPath>
    </defs>
    <Square clip="url(#upper)" />
    <g transform="translate(5.5 0)"><Square clip="url(#lower)" /></g>
    <path d="M14 75.5h172" stroke="#f6c217" strokeWidth="2.4" strokeDasharray="7 5" />
    {[49, 154].map((x) => <circle key={x} cx={x} cy="75.5" r="12.5" fill="none" stroke="#ff7a6e" strokeWidth="3" />)}
  </svg>
);
