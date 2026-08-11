// Deterministic content hashing for evidence binding (D6). Canonical JSON (recursively key-sorted) so
// the hash depends only on content, not key order or incidental formatting — the same report always
// hashes the same, and any change to the evidence changes the hash. Deterministic and pure w.r.t. its
// input (no clock, no randomness).

import { createHash } from 'node:crypto';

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

/** SHA-256 (hex) of the canonical JSON of `value`. Prefixed `sha256:` to name the algorithm. */
export function sha256(value: unknown): string {
  return 'sha256:' + createHash('sha256').update(canonicalJson(value)).digest('hex');
}
