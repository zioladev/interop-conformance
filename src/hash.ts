// Deterministic content hashing for evidence binding (D6). Canonical JSON (recursively key-sorted) so the
// hash depends only on content, not key order or incidental formatting. Deterministic and pure w.r.t. its
// input (no clock, no randomness).
//
// ONE canonical hash contract, host implementations behind it (no custom SHA-256):
//   • the default digest uses WebCrypto (`globalThis.crypto.subtle`), which exists in Node 20+ AND browsers,
//     so this module imports NO node built-in and bundles cleanly for the browser with no shim;
//   • Node entrypoints may opt into node:crypto by calling `setSha256Digest(nodeCryptoDigest)` from the
//     `./hash-node.ts` submodule ("Node crypto in Node"); the browser keeps the WebCrypto default.
// Because SHA-256 is deterministic, identical canonical UTF-8 input bytes always produce identical digests
// across hosts — parity is by construction. `sha256` is async (WebCrypto's `subtle.digest` is async).

/** Serialize a JSON value with object keys sorted recursively — a stable canonical form. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>).sort()) {
      out[k] = sortKeys((value as Record<string, unknown>)[k]);
    }
    return out;
  }
  return value;
}

/** The one hash contract: canonical UTF-8 string → `"sha256:" + hex`. Host-specific, injectable. */
export type Sha256Digest = (canonicalUtf8: string) => Promise<string>;

const HEX = (buf: ArrayBuffer): string =>
  Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

/** Default = WebCrypto (present in Node 20+ and browsers). No node built-in ⇒ browser-clean, no shim. */
const webcryptoDigest: Sha256Digest = async (canonicalUtf8) =>
  'sha256:' + HEX(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalUtf8)));

let activeDigest: Sha256Digest = webcryptoDigest;

/** Override the digest implementation (e.g. a Node `node:crypto` digest from ./hash-node.ts). */
export function setSha256Digest(digest: Sha256Digest): void {
  activeDigest = digest;
}

/** SHA-256 (hex) of the canonical JSON of `value`, via the active host digest. Prefixed `sha256:`. */
export async function sha256(value: unknown): Promise<string> {
  return activeDigest(canonicalJson(value));
}
