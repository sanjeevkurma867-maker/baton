// The pages, and the rules that keep other people's code out of them. A phone keeps its key in the
// page, so a script from anywhere else must never run there.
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
    c.header("Cache-Control", "public, max-age=31536000, immutable");
  });
  // A browser that keeps an old copy of the worker would keep the old app with it.
  app.use("/sw.js", async (c, next) => {
    await next();
    c.header("Cache-Control", "no-cache");
  });
  app.use("*", serveStatic({ root: "./web/dist" }));
  app.get("*", serveStatic({ path: "./web/dist/index.html" }));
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
