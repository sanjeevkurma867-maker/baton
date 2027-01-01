// Pictures of a seal, from the live camera or from a short film.
import { lensOf, type Gray } from "../../../shared/seal/find.ts";
import { oops } from "../words.ts";

/** Browsers only lend the camera to pages served over https, and to pages on this very device. The
 *  phone's own camera app works everywhere. */
export const canWatch = () => window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

const board = () => document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;

/** The middle square of a picture in grey, which is the square the screen shows. Seeds are yellow, red
 *  or brown, so blue and green count for more than red. */
function grab(on: CanvasRenderingContext2D, from: CanvasImageSource, width: number, height: number): Gray {
  const side = Math.min(width, height);
  const size = Math.min(side, 1080);
  if (on.canvas.width !== size) on.canvas.width = on.canvas.height = size;
  on.drawImage(from, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
  // Red, green and blue of a pixel in one number, because reading them one by one takes twice as long.
  const pixels = new Uint32Array(on.getImageData(0, 0, size, size).data.buffer);
  const gray = new Uint8Array(size * size);
  for (let k = 0; k < gray.length; k++) {
    const p = pixels[k];
    gray[k] = ((p & 255) * 51 + ((p >> 8) & 255) * 102 + ((p >> 16) & 255) * 103) >> 8;
  }
  return { data: gray, width: size, height: size, lens: (lensOf(width, height) * size) / side };
}

export type Watching = { stop(): void; pause(): void; light?: (on: boolean) => void };

/** Starts the rear camera. Right after another app has used it, a phone may refuse once, so this asks again. */
async function start(video: HTMLVideoElement): Promise<MediaStream> {
  for (let tries = 1; ; tries++) {
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      video.srcObject = stream;
      await video.play();
      return stream;
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (["NotAllowedError", "NotFoundError"].includes((e as Error).name)) {
        throw oops("The camera is not available. Allow it in your browser settings and try again.");
      }
      if (tries === 3 || !video.isConnected) {
        console.warn(e);
        throw oops("The camera did not start. Close other apps that use it, and try again.");
      }
      await new Promise((r) => setTimeout(r, 400));
    }
  }
}

/** Shows the rear camera and hands over one picture after another. */
export async function watch(video: HTMLVideoElement, see: (img: Gray) => void): Promise<Watching> {
  const stream = await start(video);
  const on = board();
  let going = true;
  const next = () => {
    if (!going) return;
    if (video.videoWidth) see(grab(on, video, video.videoWidth, video.videoHeight));
    if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(next);
    else setTimeout(next, 60);
  };
  next();
  const [track] = stream.getVideoTracks();
  const torch = !!(track.getCapabilities?.() as { torch?: boolean } | undefined)?.torch;
  return {
    pause: () => { going = false; video.pause(); },
    stop: () => { going = false; stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; },
    light: torch ? (on) => void track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }) : undefined,
  };
}

/** Goes through a film from the phone's own camera app. That works without https too. */
export async function film(file: Blob, video: HTMLVideoElement, see: (img: Gray) => boolean): Promise<void> {
  const url = URL.createObjectURL(file);
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const once = (what: string) => Promise.race([
    new Promise<void>((ok) => video.addEventListener(what, () => ok(), { once: true })),
    Promise.race([new Promise((no) => video.addEventListener("error", no, { once: true })), wait(10_000)])
      .then(() => { throw oops("That film could not be read. Try another one."); }),
  ]);
  try {
    video.srcObject = null;
    video.preload = "auto";
    video.src = url;
    await once("loadedmetadata");
    // An iPhone may load no picture of a film before somebody has played it.
    await Promise.race([video.play().catch(() => {}), wait(2_000)]);
    video.pause();
    const on = board();
    for (let t = 0.02; t < Math.min(video.duration || 0, 20); t += 0.12) {
      const ready = once("seeked");
      video.currentTime = t;
      await ready;
      if (!see(grab(on, video, video.videoWidth, video.videoHeight))) return;
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
