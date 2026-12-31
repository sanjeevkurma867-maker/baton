// The flat things that get stuck on the shapes: the screen of the phone, the ink on the box, and the seal.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { dice, scatter } from "../../shared/seal/draw.ts";
import { LABEL } from "../../shared/seal/find.ts";
import type { Browser } from "../../test/browser/browser.ts";

const INK = "#1b1410";
const bars = (r: () => number, x: number, y: number, w: number, h: number) => {
  let s = "";
  for (let at = 0; at < w;) { const a = 2 + r() * 7, b = 2 + r() * 6; if (at + a > w) break; s += `<rect x="${x + at}" y="${y}" width="${a}" height="${h}"/>`; at += a + b; }
  return s;
};
const blocks = (r: () => number, x: number, y: number, n: number, k: number) => {
  let s = "";
  const eye = (cx: number, cy: number) => `<path fill-rule="evenodd" d="M${cx} ${cy}h${7 * k}v${7 * k}h-${7 * k}zM${cx + k} ${cy + k}v${5 * k}h${5 * k}v-${5 * k}z"/><rect x="${cx + 2 * k}" y="${cy + 2 * k}" width="${3 * k}" height="${3 * k}"/>`;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (r() < 0.5 && !((i < 8 || i > n - 9) && j < 8) && !(i < 8 && j > n - 9)) s += `<rect x="${x + i * k}" y="${y + j * k}" width="${k + 0.4}" height="${k + 0.4}"/>`;
  return s + eye(x, y) + eye(x + (n - 7) * k, y) + eye(x, y + (n - 7) * k);
};

/** What a carton has on its long side. */
function side() {
  const r = dice(3);
  const line = `fill="none" stroke="${INK}" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="832" viewBox="0 0 2160 832" font-family="Archivo, Arial" fill="${INK}">
    <g transform="translate(190 330)" opacity="0.88">
      <g ${line}><path d="M34 250V70m-48 52 48-56 48 56M154 250V70m-48 52 48-56 48 56M-26 296h240"/></g>
      <g transform="translate(300 0)" ${line}><path d="M20 66h148c0 92-14 132-60 146v62h50M80 212v62H30M80 212c-46-14-60-54-60-146M108 66l-18 44 32 22-20 34"/></g>
      <g transform="translate(560 0)" ${line}><path d="M94 66v-18M-6 172C0 28 188 28 194 172c-22-22-44-22-66 0-22-22-46-22-68 0-22-22-44-22-66 0zM94 172v88c0 34 46 34 46 0"/></g>
    </g>
    <g transform="translate(1180 128)">
      <rect width="800" height="560" rx="10" fill="#fbfaf6"/>
      <g fill="${INK}">
        <text x="44" y="92" font-size="60" font-weight="800">Parcel 4821</text>
        <text x="44" y="150" font-size="34">1 phone, sealed by the seller</text>
        <rect x="44" y="184" width="712" height="6"/>
        <text x="44" y="246" font-size="30">To</text><text x="44" y="300" font-size="46" font-weight="700">Flat 12, Lake Road</text><text x="44" y="352" font-size="40">Hyderabad 500 032</text>
        ${bars(r, 44, 398, 430, 104)}
        ${blocks(r, 540, 226, 25, 8.7)}
      </g>
    </g></svg>`;
}

/** The printed label of the seal, the way the site prints it. On the small parcels the seeds are printed on it. */
function seal(seeds: boolean, big = 1) {
  const [w, h, side, top] = [84, 92, LABEL.side * big, seeds ? 12 : 17];
  const left = (w - side) / 2, ring = side * LABEL.ring * (seeds ? 1.25 : 1);
  const grains = seeds ? scatter(dice(4), "mustard", 0.42).map((g) => `<circle cx="${left + g.x * side}" cy="${top + g.y * side}" r="${g.size * side * 1.7}" fill="#2a1711"/>`).join("") : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1260" height="1380" viewBox="0 0 ${w} ${h}" font-family="Archivo, Arial" fill="#000">
    <rect width="${w}" height="${h}" fill="#fff"/>
    <path fill-rule="evenodd" d="M${left} ${top}h${side}v${side}h-${side}zM${left + ring} ${top + ring}v${side - 2 * ring}h${side - 2 * ring}v-${side - 2 * ring}z"/>${grains}
    ${seeds ? "" : `<text x="42" y="8.6" font-size="6.4" font-weight="800" text-anchor="middle">Baton seal</text>
    ${[2, w - 8].map((x) => `<path d="M${x} ${top + side / 2}h6" stroke="#000" stroke-width="0.6" stroke-dasharray="1.4 1"/>`).join("")}
    <g font-size="3.1"><text x="5" y="75">1  Stick this on so the box opens along the dashed line.</text><text x="5" y="80">2  Drop a pinch of mustard seeds in the square.</text><text x="5" y="85">3  Cover the square with clear tape and scan it.</text></g>`}
  </svg>`;
}

/** The app on the phone. It says what the real one says when somebody hands over a parcel. */
const screen = () => `<div style="width:720px;height:1533px;background:#0b3b2e;color:#fff;font-family:'Archivo',Arial;display:flex;flex-direction:column;box-sizing:border-box;padding:96px 48px 60px">
  <div style="font-size:34px;opacity:.8">Courier</div>
  <div style="font-size:74px;font-weight:700;line-height:1.05;margin-top:14px">The seal is whole</div>
  <div style="flex:1;margin:44px 0;border-radius:44px;background:#f2f5f1;display:grid;place-items:center">${seal(true, 1.4).replace('width="1260" height="1380"', 'width="600" height="657"')}</div>
  <div style="background:#f5c518;color:#13201a;border-radius:32px;font-size:48px;font-weight:700;text-align:center;padding:38px">Sign for the parcel</div></div>`;

/** The phone that somebody ordered, fresh from the shop: a mustard field in the evening. */
const wall = () => `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1533" viewBox="0 0 720 1533">
  <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#12384a"/><stop offset=".55" stop-color="#5fa3a8"/><stop offset="1" stop-color="#ffd9a0"/></linearGradient></defs>
  <rect width="720" height="1533" fill="url(#sky)"/><circle cx="500" cy="770" r="104" fill="#fff3cf"/>
  <path d="M0 930C150 850 300 860 430 910s220 40 290-20v643H0z" fill="#1d6a4d"/><path d="M0 1080c190-90 330-40 460-10s200 0 260-50v513H0z" fill="#e0a30c"/>
  <path d="M0 1260c200-80 380-40 500 0s170 20 220-10v283H0z" fill="#f7c21f"/></svg>`;

export async function prints(chrome: Browser, folder: string) {
  const page = await chrome.device("about:blank");
  const take = async (name: string, html: string, width: number, height: number) => {
    await page.ask("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await page.ask("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    await page.run(`document.documentElement.innerHTML = ${JSON.stringify(`<body style="margin:0">${html.replace("<svg ", '<svg style="display:block" ')}</body>`)}; document.fonts.ready.then(() => 1)`);
    const file = join(folder, `${name}.png`);
    writeFileSync(file, await page.shot());
    return file;
  };
  return {
    screen: await take("screen", screen(), 720, 1533), wall: await take("wall", wall(), 720, 1533), side: await take("side", side(), 2160, 832),
    seal: await take("seal", seal(false), 1260, 1380), small: await take("small", seal(true, 1.28), 1260, 1380),
  };
}
