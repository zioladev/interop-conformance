// The golden qualification proof (Phase IV / 4A). Same evidence shape, different frozen profile,
// different result — the whole thesis. Uses REAL frozen `/2` reports:
//   • reference-multi-provider-report.json      — reference-runtime/1, terminal PASS, carried orderId (provenanced)
//   • native-multi-provider-report.json         — chrome-webmcp NATIVE, terminal PASS, carried []
//   • reference-fail-multi-provider-report.json — reference-runtime/1, terminal FAIL (model-owned), provider PASS

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import {
  qualify,
  TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1 as REFERENCE,
  TRAJECTORY_MULTI_PROVIDER_NATIVE_V1 as NATIVE,
  renderQualificationResult,
} from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const load = (name: string): unknown => JSON.parse(readFileSync(join(here, 'fixtures', name), 'utf8'));
const REF = load('reference-multi-provider-report.json');
const NAT = load('native-multi-provider-report.json');
const REF_FAIL = load('reference-fail-multi-provider-report.json');
const verdictOf = (r: ReturnType<typeof qualify>, kind: string) => r.requirements.find((x) => x.requirement === kind)?.verdict;

// ── The flip: same evidence shape, different profile, different status ────────────────────────────
test('reference report → reference profile → QUALIFIED', async () => {
  const r = await qualify(REFERENCE, [REF]);
  assert.equal(r.status, 'qualified');
  assert.equal(r.missing.length, 0);
  assert.equal(r.failures.length, 0);
  assert.ok(r.requirements.every((x) => x.verdict === 'held'));
});

test('reference report → NATIVE profile → INSUFFICIENT_EVIDENCE (missing native lane)', async () => {
  const r = await qualify(NATIVE, [REF]);
  assert.equal(r.status, 'insufficient_evidence');
  assert.deepEqual(r.missing, ['native-browser-lane']);
  assert.equal(r.failures.length, 0, 'a missing lane is NOT a failure (D2)');
  assert.ok(r.requirements.every((x) => x.verdict === 'unevaluable'));
});

test('native report → NATIVE profile → QUALIFIED', async () => {
  const r = await qualify(NATIVE, [NAT]);
  assert.equal(r.status, 'qualified');
  assert.equal(r.failures.length, 0);
  // carried:[] on the native town is vacuously valid under validIfPresent (not a failure, not unevaluable).
  assert.equal(verdictOf(r, 'carriedProvenance'), 'held');
});

test('native report → reference profile → INSUFFICIENT_EVIDENCE (missing reference lane)', async () => {
  const r = await qualify(REFERENCE, [NAT]);
  assert.equal(r.status, 'insufficient_evidence');
  assert.deepEqual(r.missing, ['reference-lane']);
});

// ── The third state, and D3: a failure is not_qualified, but attribution is never relabeled ───────
test('failing reference report → reference profile → NOT_QUALIFIED, provider grade untouched (D3)', async () => {
  const r = await qualify(REFERENCE, [REF_FAIL]);
  assert.equal(r.status, 'not_qualified');
  const failed = r.failures.map((f) => f.requirement).sort();
  assert.deepEqual(failed, ['terminalAttained', 'trajectoryConformance']);
  // The failure is model-owned; Phase IV must NOT turn it into a provider failure.
  assert.equal(verdictOf(r, 'providerGrade'), 'held', 'provider grade stays PASS (D3: no relabeling)');
  assert.equal(verdictOf(r, 'noProviderOwnedFailure'), 'held');
});

// ── Evidence binding (D6) ─────────────────────────────────────────────────────────────────────────
test('result carries an evidence manifest hashing the exact report (D6)', async () => {
  const r = await qualify(REFERENCE, [REF]);
  assert.equal(r.evidence.reports.length, 1);
  const ref = r.evidence.reports[0]!;
  assert.match(ref.reportHash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(ref.reportVersion, 'provider-conformance-report/2');
  assert.equal(ref.lane.runtimeId, 'reference-runtime/1');
  // Deterministic: same evidence → same hash.
  assert.equal((await qualify(REFERENCE, [REF])).evidence.reports[0]!.reportHash, ref.reportHash);
});

test('qualifiedAt is caller-supplied (the core never reads the clock)', async () => {
  const stamped = await qualify(REFERENCE, [REF], { qualifiedAt: '2026-08-11T12:00:00.000Z' });
  assert.equal(stamped.evidence.qualifiedAt, '2026-08-11T12:00:00.000Z');
  assert.equal((await qualify(REFERENCE, [REF])).evidence.qualifiedAt, undefined);
});

// ── Mixed bundle: the profile picks the lane it needs ────────────────────────────────────────────
test('a bundle with BOTH reports qualifies each profile against its own lane', async () => {
  const bundle = [REF, NAT];
  assert.equal((await qualify(REFERENCE, bundle)).status, 'qualified');
  assert.equal((await qualify(NATIVE, bundle)).status, 'qualified');
});

test('render produces a human artifact with a Status line', async () => {
  const out = renderQualificationResult(await qualify(NATIVE, [NAT]));
  assert.match(out, /Profile: trajectory\/multi-provider-native@1/);
  assert.match(out, /Status: QUALIFIED/);
});
