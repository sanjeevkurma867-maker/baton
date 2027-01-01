// The numbers about a warehouse. The page, the README and the project document all take them from here.
import { PITCH } from "./belt.ts";

/** One camera at one speed, from `npm run belt`: how many seals of each kind it was shown, and how many of them passed. */
export type Belt = { camera: string; speed: number; seals: number; passed: Record<string, number>; seconds: number };

/** How many boxes pass a camera in an hour, with one box on every 27 cm. */
export const hourly = (speed: number) => Math.round((3600 * speed) / (PITCH / 1000) / 100) * 100;

/** Seals that should not have passed: how many were shown, and how many passed all the same. */
export function fakes({ seals, passed }: Belt) {
  const each = Object.entries(passed).filter(([what]) => what !== "whole").map(([, n]) => n);
  return { shown: seals * each.length, passed: each.reduce((a, b) => a + b, 0) };
}

/** In rupees: what the network charged for an honest order on 30 December 2026, and what a label, tape and seeds may cost. */
export const GAS = 0.3, SEALING = 1;

/** What one parcel costs with Baton, if money costs `rent` percent a year, and how many parcels one loss pays for. */
export function costs(price: number, days: number, rent: number) {
  const bonds = 2 * price * (days / 365) * (rent / 100), all = GAS + SEALING + bonds;
  return { bonds, all, pays: Math.floor(price / all) };
}
