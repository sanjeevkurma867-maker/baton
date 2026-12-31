// What the tests that play stories share: a chain, a browser, and the few things a visitor does.
import { after, before } from "node:test";
import { World } from "../../web/src/story/world.ts";
import { setup } from "../setup.ts";
import { launch, skip, type Browser, type Page } from "./browser.ts";

/** Sets up a stage on ports of its own, and takes it down when the tests in the file are done. */
export function stage(port: number) {
  let env: Awaited<ReturnType<typeof setup>>;
  let browser: Browser;
  before(async () => {
    if (!skip) [env, browser] = await Promise.all([setup(port, { pages: true }), launch()]);
  });
  after(() => {
    browser?.stop();
    env?.stop();
  });
  /** Lets the chain jump ahead instead of waiting for a deadline. */
  const wait = async (seconds: number) => {
    if (seconds) await env.chain.until((await env.chain.now()) + seconds);
  };
  return {
    visit: (path = "", script = "") => browser.device(env.url + path, { script }),
    wait,
    /** An order that this test plays itself, without a page. */
    world: () => new World(env.net, env.chain, env.relay, { deliverIn: 600 }),
    /** Goes on to the next step. Some stories wait for a deadline there. */
    on: async (page: Page, button: string, title: string, seconds = 0) => {
      await page.press(button, 20);
      await wait(seconds);
      await page.see(title, 20);
    },
  };
}

/** Lets a page's clock run twelve times as fast, so that nobody has to wait for it. */
export const hurry = (page: Page) => page.run("{ const real = Date.now, from = real(); Date.now = () => from + (real() - from) * 12; }");

/** Chooses who cheats, and waits until the seller's phone starts to learn the seal. */
export async function choose(page: Page, trick: string, width = 1280) {
  await page.ask("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
  await hurry(page);
  await page.press(trick);
  await page.see("Seller's phone");
}
