// A key that only a fingerprint or a face can use. The phone makes it and keeps it, so not even this
// page can read it. Some phones share it, locked, with their owner's other devices.
import { hexToBytes, toHex, type Address, type Hex } from "viem";
import { passkeyAccount, type Signer } from "../../../shared/passkey.ts";
import { oops } from "../words.ts";

export type Finger = { id: string; x: Hex; y: Hex };

const base64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Browsers offer this on secure pages with a real name, and "localhost" counts as one. */
export async function canTouch(): Promise<boolean> {
  if (!window.isSecureContext || !window.PublicKeyCredential || /^[\d.]+$|:/.test(location.hostname)) return false;
  return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(() => false);
}

/** The browser gives the same answer for "no", "too slow" and "not this finger". */
const plain = (e: unknown): never => {
  throw (e as Error).name === "NotAllowedError" ? oops("Nobody touched the sensor in time, so nothing was signed.") : e;
};

export async function newFinger(name: string): Promise<Finger> {
  const made = (await navigator.credentials.create({
    publicKey: {
      rp: { name: "Baton" }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name, displayName: name },
      challenge: crypto.getRandomValues(new Uint8Array(32)), pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
      timeout: 60_000,
    },
  }).catch(plain)) as PublicKeyCredential | null;
  // The key comes in a wrapper of fixed length, and its two halves are the last 64 bytes.
  const key = (made?.response as AuthenticatorAttestationResponse | undefined)?.getPublicKey();
  if (!made || key?.byteLength !== 91) throw oops("This phone cannot make that kind of key. Choose another way to sign.");
  const raw = new Uint8Array(key);
  return { id: base64(made.rawId), x: toHex(raw.slice(27, 59)), y: toHex(raw.slice(59)) };
}

export const fingerAccount = (factory: Address, { id, x, y }: Finger): Signer =>
  passkeyAccount(factory, { x, y }, async (digest) => {
    const got = (await navigator.credentials.get({
      publicKey: {
        challenge: hexToBytes(digest) as Uint8Array<ArrayBuffer>, allowCredentials: [{ type: "public-key", id: bytes(id), transports: ["internal"] }],
        userVerification: "required", timeout: 60_000,
      },
    }).catch(plain)) as PublicKeyCredential;
    const { authenticatorData, clientDataJSON, signature } = got.response as AuthenticatorAssertionResponse;
    return {
      authenticatorData: new Uint8Array(authenticatorData), clientDataJSON: new Uint8Array(clientDataJSON), signature: new Uint8Array(signature),
    };
  });
