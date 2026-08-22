// Node-only digest implementation: "Node crypto in Node". A Node entrypoint (CLI, service worker) can call
// `setSha256Digest(nodeCryptoDigest)` to route the one hash contract through node:crypto. Kept in a SEPARATE
// module so `./hash.ts` stays free of any node built-in and bundles cleanly for the browser (no shim).
import { createHash } from 'node:crypto';
import type { Sha256Digest } from './hash.ts';

export const nodeCryptoDigest: Sha256Digest = async (canonicalUtf8) =>
  'sha256:' + createHash('sha256').update(canonicalUtf8, 'utf8').digest('hex');
