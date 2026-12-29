// Strict shape checks. Every element the qualifier reads must have the shape it
// relies on, in `/2` and `/3` alike. A malformed element makes the report unreadable, with a reason:
// it is never coerced into a passing value (String(undefined) as a provider id), never read as a
// default PASS, and never left to crash qualify() with a TypeError.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { qualify, readEvidenceReport, TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1 as REFERENCE } from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const load = (n: string): any => JSON.parse(readFileSync(join(here, 'fixtures', n), 'utf8'));
const REF2 = load('reference-multi-provider-report.json');
const REF3 = load('reference-v3-multi-provider-report.json');
const mutate = (base: any, fn: (r: any) => void): any => { const r = structuredClone(base); fn(r); return r; };

const MALFORMED: Array<[string, (r: any) => void]> = [
  ['a provider entry that is null', (r) => { r.trajectories[0].providers[0] = null; }],
  ['a provider entry with no id', (r) => { delete r.trajectories[0].providers[0].id; }],
  ['a provider id that is a number', (r) => { r.trajectories[0].providers[0].id = 7; }],
  ['a provider entry with no origin', (r) => { delete r.trajectories[0].providers[0].origin; }],
  ['a provider toolEndpoint that is not a string', (r) => { r.trajectories[0].providers[0].toolEndpoint = { url: 'x' }; }],
  ['a route that is not a string', (r) => { r.trajectories[0].route = 3; }],
  ['a carried entry that is null', (r) => { r.trajectories[0].carried.push(null); }],
  ['a carried entry with no key', (r) => { r.trajectories[0].carried.push({ producedBy: { stepId: 's1', providerId: 'cafe', toolName: 'place_order' } }); }],
  ['a carried evidenceRef that is not a string', (r) => { r.trajectories[0].carried[0].evidenceRef = 1; }],
];

const MALFORMED_V2_ONLY: Array<[string, (r: any) => void]> = [
  ['no summary (was read as provider PASS)', (r) => { delete r.summary; }],
  ['a summary.provider outside PASS/FAIL', (r) => { r.summary.provider = 'GREAT'; }],
  ['a leg that is null', (r) => { r.trajectories[0].legs[0] = null; }],
  ['a leg with no outcome string', (r) => { delete r.trajectories[0].legs[0].outcome; }],
  ['legs that are not an array', (r) => { r.trajectories[0].legs = {}; }],
  ['an invariant that is null', (r) => { r.trajectories[0].invariants[0] = null; }],
  ['an invariant whose held is not a boolean', (r) => { r.trajectories[0].invariants[0].held = 'yes'; }],
  ['an attribution entry that is null', (r) => { r.trajectories[0].attribution.push(null); }],
  ['an attribution entry with no category string', (r) => { r.trajectories[0].attribution.push({ verdict: 'FAIL', signal: 's', detail: 'd' }); }],
  ['carried that is not an array', (r) => { r.trajectories[0].carried = 'none'; }],
];

for (const [label, base] of [['/2', REF2], ['/3', REF3]] as const) {
  for (const [name, fn] of MALFORMED) {
    test(`${label} · ${name} → unreadable with a reason, qualify refuses it`, async () => {
      const bad = mutate(base, fn);
      const read = readEvidenceReport(bad);
      assert.equal(read.ok, false, `${name} should be unreadable`);
      if (!read.ok) assert.ok(read.reason.length > 0);
      const q = await qualify(REFERENCE, [bad]);
      assert.notEqual(q.status, 'qualified');
      assert.equal(q.refused.length, 1);
    });
  }
}

for (const [name, fn] of MALFORMED_V2_ONLY) {
  test(`/2 · ${name} → unreadable with a reason, qualify refuses it`, async () => {
    const bad = mutate(REF2, fn);
    const read = readEvidenceReport(bad);
    assert.equal(read.ok, false, `${name} should be unreadable`);
    const q = await qualify(REFERENCE, [bad]);
    assert.notEqual(q.status, 'qualified');
    assert.equal(q.refused.length, 1);
  });
}

// Controls: the well-formed fixtures still read and qualify exactly as before.

test('control · every committed fixture still reads', () => {
  for (const n of ['native-multi-provider-report.json', 'reference-fail-multi-provider-report.json', 'reference-multi-provider-report-2.json',
    'reference-multi-provider-report.json', 'reference-v3-control-stop-multi-provider-report.json', 'reference-v3-declined-multi-provider-report.json',
    'reference-v3-multi-provider-report.json', 'reference-v3-unverified-multi-provider-report.json']) {
    const r = readEvidenceReport(load(n));
    assert.equal(r.ok, true, `${n}: ${r.ok ? '' : r.reason}`);
  }
});

test('control · a provider entry without toolEndpoint is still readable (it is optional)', () => {
  const r = mutate(REF3, (x) => { delete x.trajectories[0].providers[0].toolEndpoint; });
  assert.equal(readEvidenceReport(r).ok, true);
});

test('control · a carried value with no producedBy still reads; qualify judges its provenance', async () => {
  const r = mutate(REF3, (x) => { delete x.trajectories[0].carried[0].producedBy; });
  assert.equal(readEvidenceReport(r).ok, true);
});
