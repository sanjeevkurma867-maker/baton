// Deploys the contracts and records where they are.
//   npm run deploy -- base-sepolia
//   npm run deploy -- sepolia
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, formatEther, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { chainOf } from "../shared/chain.ts";
import type { Net } from "../shared/protocol.ts";
import { fill } from "./fill.ts";

const networks: Record<string, Pick<Net, "chainId" | "name" | "rpcUrl" | "backup" | "explorer">> = {
  local: { chainId: 31337, name: "Local test chain", rpcUrl: "/rpc", explorer: null },
  "base-sepolia": {
    chainId: 84532, name: "Base Sepolia", rpcUrl: "https://base-sepolia-rpc.publicnode.com",
    backup: "https://sepolia.base.org", explorer: "https://sepolia.basescan.org",
  },
  sepolia: {
    chainId: 11155111, name: "Ethereum Sepolia", rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    backup: "https://sepolia.drpc.org", explorer: "https://sepolia.etherscan.io",
  },
};

/** Ten seconds lets a whole dispute finish on stage. A real deployment would use a day. */
const MIN_WINDOW = 10;
/** How long somebody who backs a carrier must wait before leaving. A real deployment would use a week. */
const NOTICE = 60n;
/** All five contracts together take a little less than this. */
const GAS = 10_500_000n;

type Placed = Record<string, { address: string; tx: Hex; gas: string }>;

/** Puts the addresses into the README. */
function fillReadme(net: Net, txs: Placed) {
  const what: Record<string, string> = {
    Baton: "Holds the money and decides who pays", TestRupee: "Play money that anyone can make",
    Batch: "Sends several signed actions as one transaction",
    Passkeys: "Makes wallets that open with a fingerprint", Pools: "Lets people stand behind a carrier with their money",
  };
  const rows = Object.keys(what).map((name) => {
    const { address, tx } = txs[name];
    return `| **${name}** | ${what[name]} | [\`${address}\`](${net.explorer}/address/${address}#code) | [${tx.slice(0, 10)}…](${net.explorer}/tx/${tx}) |`;
  });
  fill("README.md", "contracts", [
    `The contracts are live on **${net.name}** (chain ${net.chainId}).`, "",
    "| Contract | What it does | Address | Deployed in |", "|---|---|---|---|", ...rows,
  ]);
}

/** Asks a few times, because the next machine may know what this one has not heard yet. */
async function patient<T>(ask: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await ask();
    } catch (e) {
      if (i === 4) throw e;
      await new Promise((r) => setTimeout(r, 2_000));
    }
  }
}

export async function deploy(network: string, key: Hex, rpc?: string, { save = true } = {}) {
  const base = networks[network];
  if (!base) throw new Error(`Unknown network "${network}". Choose ${Object.keys(networks).join(", ")}.`);
  const url = rpc ?? base.rpcUrl;
  const chain = chainOf({ ...base, rpcUrl: url } as Net);
  const account = privateKeyToAccount(key);
  const client = createPublicClient({ chain, transport: http(url), pollingInterval: network === "local" ? 100 : 2_000 });
  const wallet = createWalletClient({ account, chain, transport: http(url) });

  const seen = await client.getChainId();
  if (seen !== base.chainId) throw new Error(`Expected chain ${base.chainId} but the node is on ${seen}.`);
  const balance = await client.getBalance({ address: account.address });
  console.log(`Deploying to ${base.name} from ${account.address} (${formatEther(balance)} ETH)`);
  // Better to stop now than halfway, with the test ETH gone and nothing to show for it.
  const need = GAS * (await client.estimateFeesPerGas()).maxFeePerGas;
  if (balance < need) {
    throw new Error(`This takes about ${Number(formatEther(need)).toFixed(5)} test ETH today, and the account has ${formatEther(balance)}. Get some more from a faucet, then run it again.`);
  }

  const txs: Placed = {};
  let deployBlock = 0;
  // A public node is many machines, and one of them can be a block behind. So the count is kept here.
  let nonce = await client.getTransactionCount({ address: account.address, blockTag: "pending" });
  const put = async (name: string, args: unknown[] = []) => {
    const artifact = JSON.parse(readFileSync(`contracts/out/${name}.sol/${name}.json`, "utf8"));
    const hash = await patient(() => wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object, args, nonce } as never));
    nonce++;
    const r = await client.waitForTransactionReceipt({ hash, timeout: 180_000 });
    if (r.status !== "success" || !r.contractAddress) throw new Error(`${name} did not deploy.`);
    txs[name] = { address: r.contractAddress, tx: hash, gas: r.gasUsed.toString() };
    deployBlock ||= Number(r.blockNumber);
    console.log(`  ${name.padEnd(10)} ${r.contractAddress}  gas ${r.gasUsed}`);
    return r.contractAddress;
  };

  const token = await put("TestRupee");
  const baton = await put("Baton", [token, MIN_WINDOW]);
  const batch = await put("Batch");
  const passkeys = await put("Passkeys");
  const pools = await put("Pools", [baton, NOTICE]);
  const net: Net = { ...base, baton, token, batch, passkeys, pools, deployBlock };
  if (!save) return net;
  mkdirSync("deployments", { recursive: true });
  writeFileSync(`deployments/${network}.json`, `${JSON.stringify({ net, minWindow: MIN_WINDOW, txs }, null, 2)}\n`);
  console.log(`Saved deployments/${network}.json`);
  if (net.explorer) {
    fillReadme(net, txs);
    console.log("Wrote the addresses into README.md");
  }
  return net;
}

if (import.meta.filename === process.argv[1]) {
  if (existsSync(".env")) process.loadEnvFile(".env");
  const network = process.argv[2] ?? "";
  const key = process.env.DEPLOYER_KEY;
  if (!networks[network] || network === "local") {
    console.error("Usage: npm run deploy -- base-sepolia   (or sepolia)");
    process.exit(1);
  }
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) {
    console.error("Set DEPLOYER_KEY in .env. Use an account made for test networks, never one that holds real money.");
    process.exit(1);
  }
  deploy(network, key as Hex, process.env.RPC_URL).catch((e) => {
    console.error(e.shortMessage ?? e.message);
    process.exit(1);
  });
}
