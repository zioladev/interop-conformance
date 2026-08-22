// Evidence validation: Phase IV consumes the `/2` CONTRACT, and a report that doesn't declare it (or
// is malformed) is UNREADABLE — which becomes insufficient_evidence downstream, never a failure.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { readEvidenceReport, qualify, TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1 as REFERENCE } from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const REF = JSON.parse(readFileSync(join(here, 'fixtures', 'reference-multi-provider-report.json'), 'utf8'));

test('a valid /2 report reads', async () => {
  const r = readEvidenceReport(REF);
  assert.equal(r.ok, true);
});

test('a report declaring another contract version is unreadable', async () => {
  const wrong = { ...REF, reportVersion: 'provider-conformance-report/1' };
  const r = readEvidenceReport(wrong);
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.reason, /unsupported report version/);
});

test('a malformed lane is unreadable', async () => {
  const bad = { ...REF, lane: { runtimeId: 42 } };
  const r = readEvidenceReport(bad);
  assert.equal(r.ok, false);
});

test('an unreadable report in the bundle → the required lane is absent → insufficient_evidence (not failure)', async () => {
  const wrongVersion = { ...REF, reportVersion: 'provider-conformance-report/1' };
  const r = await qualify(REFERENCE, [wrongVersion]);
  assert.equal(r.status, 'insufficient_evidence');
  assert.deepEqual(r.missing, ['reference-lane']);
  assert.equal(r.failures.length, 0);
});

test('non-object evidence is unreadable', async () => {
  assert.equal(readEvidenceReport(null).ok, false);
  assert.equal(readEvidenceReport('nope').ok, false);
  assert.equal(readEvidenceReport([]).ok, false);
});
