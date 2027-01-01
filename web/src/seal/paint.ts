import type { Gray } from "../../../shared/seal/find.ts";

/** Shows a grey picture. Paper and tape are never quite grey, so it gets a little warmer. */
export function paint(canvas: HTMLCanvasElement | null, picture: Gray | null) {
  const on = canvas?.getContext("2d");
  if (!on || !picture) return;
  const { data, width, height } = picture;
  const img = on.createImageData(width, height);
  for (let i = 0; i < data.length; i++) {
    img.data[4 * i] = Math.min(255, data[i] * 1.04 + 4);
    img.data[4 * i + 1] = data[i] * 0.99 + 2;
    img.data[4 * i + 2] = data[i] * 0.92;
    img.data[4 * i + 3] = 255;
  }
  on.putImageData(img, 0, 0);
}
