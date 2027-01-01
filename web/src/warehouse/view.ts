// How the pictures of the loading dock are taken. The studio renders them like this, and the page puts them together
// again, so both of them need the same numbers. There is no perspective: a box that moves along the belt moves straight
// to the right in the picture, and looks the same everywhere.
import { SIZES } from "./belt.ts";

/** To the right along the belt, up, and towards whoever looks at it. All in centimetres, from the middle of the belt. */
export type Spot = readonly [number, number, number];
/** How far one looks down, in degrees, and how far things that are nearer stand to the right. */
export const DOWN = 32, LEAN = 0.3;
/** Dots for a centimetre. The pictures for small screens have half of that. */
export const DOTS = 20;
const [sin, cos] = [Math.sin((DOWN * Math.PI) / 180), Math.cos((DOWN * Math.PI) / 180)];

/** Where a spot is in the picture: centimetres to the right, and down. */
export const seenAt = ([x, y, z]: Spot): [number, number] => [x + LEAN * z, z * sin - y * cos];

/** From one rib of the belt to the next. Both tiles below repeat after a whole number of them. */
export const RIB = 2.6;
/** The camera hangs this high. */
export const HANGS = 30;
type Sprite = { size: [number, number]; to: Spot };
const box = ([x, z, y]: readonly [number, number, number]): Sprite => ({
  // There has to be room for the shadow, on the right more than on the left.
  size: [Math.ceil((x + LEAN * z) / 10 + 15) * DOTS, Math.ceil((y * cos + z * sin) / 10 + 9) * DOTS], to: [2.5, y / 20, 0],
});
/** Each picture, and the spot in its middle. */
export const SPRITES = {
  "dock-belt": { size: [10 * RIB * DOTS, 248], to: [0, 0, 0] },
  "dock-bed": { size: [9 * RIB * DOTS, 320], to: [0, -1.8, 0] },
  "dock-camera": { size: [320, 720], to: [-1, 24.5, 0] },
  "dock-tray": { size: [680, 440], to: [0, -2.4, 0] },
  "dock-flat": box(SIZES.flat), "dock-usual": box(SIZES.usual), "dock-tall": box(SIZES.tall),
} satisfies Record<string, Sprite>;
