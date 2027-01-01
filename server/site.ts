// The pages, and the rules that keep other people's code out of them. A phone keeps its key in the
// page, so a script from anywhere else must never run there.
import { networkInterfaces } from "node:os";
import { serveStatic } from "@hono/node-server/serve-static";
import type { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import type { Net } from "../shared/protocol.ts";

export function addPages(app: Hono, { rpcUrl, backup }: Net) {
  const nodes = [rpcUrl, backup].flatMap((url) => (url?.startsWith("http") ? [new URL(url).origin] : []));
  const own = ["'self'"];
  app.use("*", secureHeaders({
    referrerPolicy: "no-referrer",
    contentSecurityPolicy: {
      defaultSrc: ["'none'"], scriptSrc: own, styleSrc: own, fontSrc: own, workerSrc: own, manifestSrc: own,
      imgSrc: [...own, "data:", "blob:"], mediaSrc: [...own, "blob:"], connectSrc: [...own, ...nodes],
      baseUri: ["'none'"], formAction: ["'none'"], frameAncestors: ["'none'"],
    },
    permissionsPolicy: { camera: ["self"], microphone: [], geolocation: [], payment: [], usb: [] },
  }));
  app.use("/assets/*", async (c, next) => {
    await next();
    if (c.res.ok) c.header("Cache-Control", "public, max-age=31536000, immutable");
  });
  // Pictures keep their names, so a browser may keep them for a day and no longer.
  app.use("/art/*", async (c, next) => {
    await next();
    if (c.res.ok) c.header("Cache-Control", "public, max-age=86400");
  });
  // A browser that keeps an old copy of the worker would keep the old app with it.
  app.use("/sw.js", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-cache");
  });
  // A shared link shows a picture, and whoever fetches it needs its whole address. Only the server knows that.
  app.use("*", async (c, next) => {
    await next();
    if (!c.res.ok || !c.res.headers.get("Content-Type")?.startsWith("text/html")) return;
    const { host, protocol } = new URL(c.req.url);
    const at = `${c.req.header("X-Forwarded-Proto")?.startsWith("https") ? "https:" : protocol}//${host}`;
    const page = (await c.res.text()).replace('content="/preview.jpg"', `content="${at}/preview.jpg"`);
    // Asked for again each time, so that nobody is left with the page from before an update.
    c.res = c.html(page, 200, { "Cache-Control": "no-cache" });
  });
  app.use("/assets/*", serveStatic({ root: "./web/dist", precompressed: true }));
  app.use("*", serveStatic({ root: "./web/dist" }));
  // A page from before an update may ask for a file that is gone. The front page is not an answer to that.
  for (const files of ["/assets/*", "/art/*"]) app.get(files, (c) => c.notFound());
  app.get("*", serveStatic({ path: "./web/dist/index.html" }));
}

/**
 * A free server falls asleep when nobody has called for 15 minutes. The next visitor then waits a minute, and until
 * then the watchtower answers for nobody. So it calls its own public address before that.
 */
export const stayAwake = (url: string) => setInterval(() => void fetch(`${url}/api/config`).catch(() => {}), 10 * 60_000);

/** Where phones next to this computer find it. This looks each time, because people carry a laptop to another network. */
export function wifi(all = networkInterfaces()) {
  const found = Object.entries(all).flatMap(([name, list]) => (list ?? []).map((a) => ({ ...a, name })))
    // A computer that no network has given an address makes one up, and it begins like this.
    .filter((a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."));
  // A VPN has an address too, and no phone is in there.
  return (found.find((a) => /^(en|eth|wl|wi-?fi)/i.test(a.name)) ?? found[0])?.address;
}

/** A phone on the same Wi-Fi cannot reach a chain on this computer, so pass its reads through. */
export function addLocalChain(app: Hono, rpc: string) {
  const reads = new Set([
    "eth_blockNumber", "eth_call", "eth_chainId", "eth_getBlockByNumber", "eth_getBlockByHash", "eth_getCode",
    "eth_getLogs", "eth_getTransactionByHash", "eth_getTransactionReceipt", "eth_getBalance",
  ]);
  app.post("/rpc", async (c) => {
    const body = await c.req.json();
    const list = Array.isArray(body) ? body : [body];
    if (list.length > 50 || list.some((r) => !reads.has(r?.method))) return c.json({ error: "Reads only." }, 403);
    const res = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return c.json(await res.json());
  });
}
