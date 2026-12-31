// A pretend phone with a fingerprint reader. It answers the way real ones do, so the contract and the
// other phones cannot tell the difference.
import { p256 } from "@noble/curves/p256.js";
import { concatHex, hexToBytes, sha256, toHex } from "viem";
import { passkeyAccount, type Signer } from "../shared/passkey.ts";
import type { Net } from "../shared/protocol.ts";

/** `touches` counts how often this person was asked for their finger. */
export function finger(net: Net, host = "baton.example"): Signer & { touches: number } {
  const secret = p256.utils.randomPrivateKey();
  const raw = p256.getPublicKey(secret, false);
  const text = new TextEncoder();
  const who = passkeyAccount(net.passkeys, { x: toHex(raw.slice(1, 33)), y: toHex(raw.slice(33)) }, async (digest) => {
    me.touches++;
    const challenge = Buffer.from(hexToBytes(digest)).toString("base64url");
    const client = text.encode(JSON.stringify({ type: "webauthn.get", challenge, origin: `https://${host}`, crossOrigin: false }));
    // The site, then flags for "touched" and "the finger was checked", then a counter.
    const data = hexToBytes(concatHex([sha256(text.encode(host)), "0x05", "0x00000000"]));
    const signed = hexToBytes(sha256(concatHex([toHex(data), sha256(client)])));
    return { authenticatorData: data, clientDataJSON: client, signature: p256.sign(signed, secret, { prehash: false }).toDERRawBytes() };
  });
  const me = Object.assign(who, { touches: 0 });
  return me;
}
