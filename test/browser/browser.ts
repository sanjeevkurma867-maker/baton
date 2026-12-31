// The browser that the tests use: Chrome, or Safari's engine with ENGINE=safari.
import { Chrome, chromePath, type Browser } from "./chrome.ts";

export type { Browser, Page } from "./chrome.ts";
const safari = process.env.ENGINE === "safari" ? await import("./safari.ts") : null;

/** Why the tests cannot run here, or false if they can. */
export const skip = !safari && !chromePath && "Chrome is not installed";
/** `film` is a Y4M file that the pretend camera plays again and again. */
export const launch = (film?: string): Promise<Browser> => (safari ? new safari.Safari(film) : new Chrome(film)).start();
