// What the film shows on top of the page: a pointer, a ring around what is being talked about, the
// words at the bottom, a piece of code, other screens lying on a table, and a card for the end.
// It runs inside the page, but outside of its <body>.
export const BAND = 92;

const FONT = '"Anek Latin Variable", "Helvetica Neue", Arial, sans-serif';
const css = `
  * { box-sizing: border-box; margin: 0; }
  .top { position: fixed; pointer-events: none; z-index: 2147483647; }
  .band { inset: auto 0 0 0; height: ${BAND}px; padding: 0 60px; background: #062a20; color: #fff; display: grid; place-items: center; text-align: center;
    font: 550 26px/1.26 ${FONT}; text-wrap: balance; }
  .note { bottom: ${BAND + 14}px; padding: 6px 14px 7px; background: #fff; color: #0f1f19; border-radius: 10px; box-shadow: 0 10px 28px -8px rgb(3 24 17 / 0.55); display: none;
    font: 600 16px/1.35 ${FONT}; }
  .note.on { display: block; }
  /* Yellow with a dark edge, so that it can be seen on white, on green and on yellow. */
  .ring { border: 5px solid #f6c217; border-radius: 14px; box-shadow: 0 0 0 2px #0a3a2d, inset 0 0 0 2px #0a3a2d; opacity: 0; transition: opacity 0.25s; }
  .ring.on { opacity: 1; }
  .hand { left: 0; top: 0; width: 34px; height: 34px; opacity: 0; transition: opacity 0.25s; }
  .hand.on { opacity: 1; animation: none; }
  .hand path { fill: #0f1f19; stroke: #fff; stroke-width: 1.7; stroke-linejoin: round; transition: transform 0.1s; }
  .hand.down path { transform: scale(0.8); }
  .card, .code, .table { inset: 0 0 ${BAND}px 0; display: none; font: 400 27px/1.4 ${FONT}; }
  .on { animation: in 0.45s; }
  .card, .code { background: #0a3a2d; color: #fff; align-content: center; justify-items: start; padding: 0 110px; }
  .card.on, .code.on { display: grid; }
  .card { gap: 10px; background: radial-gradient(70% 90% at 78% 20%, #1a6650 0, #0a3a2d00 72%), #0a3a2d; }
  .card svg { width: 190px; transform: rotate(-22deg); margin-bottom: 26px; overflow: visible; }
  .card b { font-size: 66px; font-weight: 700; letter-spacing: -0.028em; line-height: 1; max-width: 8.7em; text-wrap: balance; }
  .card p { position: relative; color: #d5e5dd; font-size: 24px; }
  .card b + p { margin-top: 8px; }
  .card img { position: absolute; right: -26px; top: 22px; width: 590px; }
  .code { padding: 0 60px; background: #062a20; }
  .code p { font-size: 19px; color: #a9c4b8; padding-bottom: 20px; }
  .code pre { font: 500 18.5px/1.62 ui-monospace, "SF Mono", Menlo, monospace; width: 100%; }
  .code span { display: block; padding: 0 14px; border-left: 5px solid transparent; transition: background 0.25s; min-height: 1.62em; }
  .code span.lit { background: #14503f; border-color: #f6c217; }
  .code i { font-style: normal; } .code .k { color: #7fdcb4; } .code .s { color: #ffd44d; } .code .c { color: #8fb0a2; }
  .table.on { display: block; background: radial-gradient(60% 90% at 30% 30%, #17594570 0, #0a3a2d00 74%), #0a3a2d; }
  .table figure { position: absolute; }
  .table figcaption { font-weight: 650; font-size: 21px; line-height: 30px; padding-bottom: 6px; color: #fff; }
  .table div { position: relative; overflow: hidden; border-radius: 16px; }
  .table .phone { border: 9px solid #06110d; border-radius: 34px; box-shadow: 0 0 0 1.5px #3b6a5a, 0 26px 50px -18px rgb(0 0 0 / 0.6); }
  .table img { display: block; width: 100%; height: 100%; }
  .table div i { position: absolute; width: 54px; height: 54px; margin: -27px 0 0 -27px; border-radius: 50%; background: #f6c217b0; border: 3px solid #0a3a2d; animation: tap 0.7s forwards; }
  @keyframes in { from { opacity: 0; } }
  @keyframes tap { 0% { transform: scale(0.3); opacity: 0; } 25% { transform: none; opacity: 1; } 60% { opacity: 1; } 100% { transform: scale(1.5); opacity: 0; } }
`;

export const overlay = `(() => {
  const start = () => {
    if (window.film) return;
    const root = document.createElement("div");
    const top = root.attachShadow({ mode: "open" });
    const css = new CSSStyleSheet();
    css.replaceSync(${JSON.stringify(css)});
    top.adoptedStyleSheets = [css];
    top.innerHTML = '<div class="top table"></div><div class="top ring"></div><div class="top code"></div><div class="top card"></div><div class="top band"></div><div class="top note"></div>'
      + '<svg class="top hand" viewBox="0 0 24 24"><path d="M4 2v17l4.6-4.3 3 6.9 3.2-1.4-3-6.7h6.4z"/></svg>';
    document.documentElement.append(root);
    const room = new CSSStyleSheet();
    room.replaceSync("body { padding-bottom: ${BAND}px !important; } html { scroll-behavior: auto !important; scrollbar-width: none; }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, room];
    const [table, ring, code, card, band, note, hand] = top.children;
    const add = (to, tag, set) => { const e = Object.assign(document.createElement(tag), set); to.append(e); return e; };
    let at = null, idle;
    const hide = () => hand.classList.remove("on");
    const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2;
    const glide = (ms, step) => new Promise((done) => {
      const from = performance.now();
      const tick = (now) => {
        const t = Math.min(1, Math.max(0, now - from) / ms);
        step(ease(t));
        t < 1 ? requestAnimationFrame(tick) : done();
      };
      requestAnimationFrame(tick);
    });
    window.film = {
      say: (words) => { band.textContent = words; },
      /** Small words that stay above the big ones, on one side. */
      note: (words, side) => { note.textContent = words; note.style[side] = "40px"; note.classList.toggle("on", !!words); },
      /** Moves the pointer, faster over short ways. The first time it comes in from the lower right.
          When there is nothing to do for it, it goes away, so that it does not cover any words. */
      move: async (x, y) => {
        clearTimeout(idle);
        hand.classList.add("on");
        const [a, b] = at ?? [innerWidth + 40, innerHeight - 160];
        const way = Math.hypot(x - a, y - b);
        at = [x, y];
        if (way > 1) await glide(280 + way * 0.75, (t) => { hand.style.transform = "translate(" + (a + (x - a) * t - 5) + "px, " + (b + (y - b) * t - 3) + "px)"; });
        idle = setTimeout(hide, 1300);
      },
      press: (down) => hand.classList.toggle("down", down),
      rest: hide,
      scroll: async (y) => {
        const from = scrollY;
        const to = Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight));
        // The ring does not move with the page.
        if (Math.abs(to - from) > 1) ring.classList.remove("on");
        if (Math.abs(to - from) > 1) await glide(450 + Math.abs(to - from) * 0.45, (t) => scrollTo(0, from + (to - from) * t));
      },
      ring: (r, room) => {
        if (r) Object.assign(ring.style, { left: r.x - 10 + "px", top: r.y - room + "px", width: r.width + 20 + "px", height: r.height + 2 * room + "px" });
        ring.classList.toggle("on", !!r);
      },
      /** Lines of code, each a list of words and what kind they are. */
      code: (title, lines) => {
        code.replaceChildren();
        add(code, "p", { textContent: title });
        const pre = add(code, "pre", {});
        for (const line of lines) {
          const row = add(pre, "span", {});
          for (const [kind, words] of line) add(row, "i", { className: kind, textContent: words });
        }
        code.classList.add("on");
        hide();
      },
      light: (from, to) => code.querySelectorAll("span").forEach((e, k) => e.classList.toggle("lit", k + 1 >= from && k + 1 <= to)),
      closeCode: () => code.classList.remove("on"),
      /** Other screens, side by side on a table. */
      table: (screens) => {
        for (const { title, phone, x, y, width, height } of screens) {
          const f = add(table, "figure", {});
          Object.assign(f.style, { left: x + "px", top: y + "px" });
          add(f, "figcaption", { textContent: title });
          const frame = add(f, "div", { className: phone ? "phone" : "" });
          Object.assign(frame.style, { width: width + (phone ? 18 : 0) + "px", height: height + (phone ? 18 : 0) + "px" });
          add(frame, "img", {});
        }
        table.classList.add("on");
      },
      screen: (k, data) => { table.children[k].querySelector("img").src = "data:image/jpeg;base64," + data; },
      tap: (k, x, y) => {
        const dot = add(table.children[k].querySelector("div"), "i", {});
        Object.assign(dot.style, { left: x * 100 + "%", top: y * 100 + "%" });
        setTimeout(() => dot.remove(), 750);
      },
      card: (title, lines) => {
        card.innerHTML = '<img src="/art/sealed.webp" alt=""><svg viewBox="0 0 120 30"><rect width="120" height="30" rx="15" fill="#f6c217"/><path d="M44 0h32v30H44z" fill="#fff"/></svg>';
        add(card, "b", { textContent: title });
        for (const line of lines) add(card, "p", { textContent: line });
        card.classList.add("on");
        hide();
        ring.classList.remove("on");
      },
    };
  };
  document.body ? start() : addEventListener("DOMContentLoaded", start);
})()`;
