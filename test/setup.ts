// A private chain, the contracts and the relay, on ports of their own.
import { spawn } from "node:child_process";
import type { Server } from "node:http";
import { serve } from "@hono/node-server";
import { createPublicClient, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { deploy } from "../scripts/deploy.ts";
import { createApp } from "../server/app.ts";
import { addLocalChain, addPages } from "../server/site.ts";
import { Chain } from "../shared/chain.ts";
import type { Call, Net } from "../shared/protocol.ts";

const KEY: Hex = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80"; // published test key

/** Jumps the test chain forward instead of waiting. The contract only ever sees block time. */
class FastChain extends Chain {
  constructor(net: Net) {
    super(net);
    Object.assign(this.client, { pollingInterval: 30 }); // blocks come at once here
  }
  async until(time: number): Promise<void> {
    if ((await this.now()) >= time) return;
    await this.client.request({ method: "evm_setNextBlockTimestamp", params: [time] } as never);
    await this.client.request({ method: "evm_mine", params: [] } as never);
  }
}

/** `pages` serves the website too, for a real browser, and lets time pass on its own. */
export async function setup(port: number, { pages = false } = {}) {
  const rpc = `http://127.0.0.1:${port}`;
  const anvil = spawn("node_modules/.bin/anvil", ["--port", String(port), "--silent"], { stdio: "ignore" });
  process.once("exit", () => anvil.kill()); // even if a test ends badly
  const client = createPublicClient({ transport: http(rpc) });
  for (let i = 0; ; ++i) {
    try {
      await client.getBlockNumber();
      break;
    } catch (e) {
      if (i > 200) throw e;
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  const net: Net = { ...(await deploy("local", KEY, rpc, { save: false })), rpcUrl: rpc };
  // From here on a block comes every second, whether anything happens or not.
  if (pages) await client.request({ method: "evm_setIntervalMining", params: [1] } as never);
  const lines: string[] = [];
  const publicNet = pages ? { ...net, rpcUrl: "/rpc" } : net;
  const { app, watch } = createApp({ net, publicNet, relayer: privateKeyToAccount(KEY), log: (l) => lines.push(l) });
  if (pages) {
    addLocalChain(app, rpc);
    addPages(app, publicNet);
  }
  let server = serve({ fetch: app.fetch, port: port + 1 });
  const url = `http://127.0.0.1:${port + 1}`;
  const relay = async (list: Call[]): Promise<Hex> => {
    const res = await fetch(`${url}/api/relay`, { method: "POST", body: JSON.stringify({ calls: list }) });
    const body = (await res.json()) as { hash?: Hex; error?: string };
    if (!body.hash) throw new Error(body.error);
    return body.hash;
  };
  return {
    net, url, relay, lines, watch: () => watch(true), chain: new FastChain(net),
    /** Cuts everyone off: no website, no mailbox, no relay and no chain. */
    dark: async () => {
      const closed = new Promise((ok) => server.close(ok));
      (server as Server).closeAllConnections();
      await closed;
    },
    light: () => new Promise<void>((ok) => { server = serve({ fetch: app.fetch, port: port + 1 }, () => ok()); }),
    stop: () => {
      server.close();
      (server as Server).closeAllConnections(); // phones keep a question open for twenty seconds
      anvil.kill();
    },
  };
}
