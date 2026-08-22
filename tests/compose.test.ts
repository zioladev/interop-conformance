// 4B: multi-report evidence composition. The new thing is combining several reports into ONE
// qualification without losing provenance or merging partial truths (D8). Uses REAL fixtures:
//   ref1, ref2      — same target group (order-then-pastry/3c-live, reference-runtime/1), both PASS
//   ref-fail        — same target group, terminal FAIL (conflicts with ref1/ref2)
//   native          — order-then-drift/native-town, chrome-webmcp NATIVE, PASS

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import {
  qualify,
  TRAJECTORY_MULTI_PROVIDER_DUAL_LANE_V1 as DUAL,
  TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1 as REFERENCE,
  type QualificationProfile,
} from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const load = (n: string): unknown => JSON.parse(readFileSync(join(here, 'fixtures', n), 'utf8'));
const REF1 = load('reference-multi-provider-report.json');
const REF2 = load('reference-multi-provider-report-2.json');
const REF_FAIL = load('reference-fail-multi-provider-report.json');
const NAT = load('native-multi-provider-report.json');

// ── Positive composition: two lanes, two reports, each lane satisfied ATOMICALLY by its own report ──
test('dual-lane profile → QUALIFIED by composing the reference report AND the native report', async () => {
  const r = await qualify(DUAL, [REF1, NAT]);
  assert.equal(r.status, 'qualified');
  // Requirement→evidence mapping: the reference-lane requirements are backed by the reference report,
  // the native-lane requirements by the native report — never stitched (D8).
  const refReqs = r.requirements.filter((x) => x.lane === 'reference-lane');
  const natReqs = r.requirements.filter((x) => x.lane === 'native-browser-lane');
  const refHash = r.evidence.lanes.find((l) => l.lane === 'reference-lane')!.reportHashes[0];
  const natHash = r.evidence.lanes.find((l) => l.lane === 'native-browser-lane')!.reportHashes[0];
  assert.notEqual(refHash, natHash);
  assert.ok(refReqs.every((x) => x.evidence === refHash), 'reference reqs backed by the reference report');
  assert.ok(natReqs.every((x) => x.evidence === natHash), 'native reqs backed by the native report');
});

test('dual-lane profile with only the reference report → INSUFFICIENT (native lane absent)', async () => {
  const r = await qualify(DUAL, [REF1]);
  assert.equal(r.status, 'insufficient_evidence');
  assert.ok(r.missing.includes('native-browser-lane'));
  assert.equal(r.failures.length, 0);
});

// ── The anti-merge law: a same-trajectory profile MUST NOT fuse two different journeys ──────────────
test('a same-trajectory-strict profile refuses to compose two DIFFERENT trajectories (D8)', async () => {
  const strict: QualificationProfile = Object.freeze({
    ...DUAL,
    id: 'trajectory/multi-provider-portable@0-draft',
    crossLaneCompatibility: { sameTrajectory: true },
  }) as QualificationProfile;
  // ref (order-then-pastry) qualifies reference; native (order-then-drift) qualifies native — but they
  // are DIFFERENT journeys, so the composed "portable" claim is not supported by compatible evidence.
  const r = await qualify(strict, [REF1, NAT]);
  assert.equal(r.status, 'insufficient_evidence', 'not qualified — the runtime must not fuse two partial truths');
  assert.ok(r.missing.some((m) => m.startsWith('cross-lane-compatibility')));
  assert.equal(r.failures.length, 0, 'incompatibility is missing-evidence, not a failure');
});

// ── Deterministic duplicate / conflict handling on one lane ─────────────────────────────────────────
test('duplicate agreeing evidence (two passing reference reports) → QUALIFIED, both recorded, deterministic', async () => {
  const a = await qualify(REFERENCE, [REF1, REF2]);
  const b = await qualify(REFERENCE, [REF2, REF1]); // order must not matter
  assert.equal(a.status, 'qualified');
  assert.deepEqual(a.evidence.lanes[0]!.reportHashes.slice().sort(), b.evidence.lanes[0]!.reportHashes.slice().sort());
  assert.equal(a.evidence.lanes[0]!.reportHashes.length, 2, 'both same-target runs are recorded');
  assert.equal(a.evidence.bundleHash, b.evidence.bundleHash, 'bundle hash is order-independent');
});

test('conflicting same-target evidence (a passing AND a failing run) → NOT_QUALIFIED (no cherry-picking)', async () => {
  const r = await qualify(REFERENCE, [REF1, REF_FAIL]);
  assert.equal(r.status, 'not_qualified', 'a passing sibling run cannot mask a same-target failure');
  assert.ok(r.failures.some((f) => f.requirement === 'terminalAttained'));
  // D3 still holds: the failure is model-owned, provider grade is untouched.
  assert.equal(r.requirements.find((x) => x.requirement === 'providerGrade')?.verdict, 'held');
});

// ── Bundle manifest ────────────────────────────────────────────────────────────────────────────────
test('the manifest binds the whole bundle: per-lane evidence + a bundle hash', async () => {
  const r = await qualify(DUAL, [REF1, NAT]);
  assert.equal(r.evidence.lanes.length, 2);
  assert.match(r.evidence.bundleHash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(r.evidence.reports.length, 2, 'two contributing reports');
  // Every contributing report is referenced with its provenance.
  assert.ok(r.evidence.reports.every((x) => x.reportVersion === 'provider-conformance-report/2' && /^sha256:/.test(x.reportHash)));
});
