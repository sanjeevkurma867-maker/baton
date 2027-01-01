// Looks for everything on a page that does not fit, the way a person with a small phone would notice it.

/** Opens the menu and everything that folds out, and returns what reaches over the side of the screen, or of its own box. */
export const OVER = `(async () => {
  window.looking = true;
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  // Some pages open before the server has answered, and the light in the menu comes later.
  while (!document.querySelector("main > *") || document.querySelector(".waiting, .bones, .top:not(:has(.net))")) await nap(50);
  const wide = document.documentElement.clientWidth, over = new Set();
  const look = (what) => {
    for (const e of document.querySelectorAll(what)) {
      const { left, right, width } = e.getBoundingClientRect();
      if (width && e.checkVisibility() && (left < -1 || right > wide + 1)) over.add((e.getAttribute("class") || e.nodeName) + " from " + Math.round(left) + " to " + Math.round(right));
    }
  };
  for (const d of document.querySelectorAll("details")) d.open = true;
  await nap(300);
  look("details, details > *, .net *");
  if (document.documentElement.scrollWidth > wide) over.add("the page is " + document.documentElement.scrollWidth + " wide");
  for (const e of document.querySelectorAll("main :not(svg *), .bar *")) {
    const more = e.scrollWidth - e.clientWidth, { overflowX } = getComputedStyle(e);
    if (!e.clientWidth || more < 2 || !e.checkVisibility()) continue;
    const words = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
    // Nobody looks for what hides at the side. Only the list of the parts of a page may move there.
    if (/auto|scroll/.test(overflowX) ? !e.closest(".jump") : words && overflowX === "visible") over.add("'" + e.innerText.slice(0, 40) + "' needs " + more + " more");
  }
  const menu = document.querySelector(".burger");
  if (menu) {
    menu.click();
    await nap(300);
    look(".top nav, .top nav *");
    menu.click();
  }
  return [...over];
})()`;
