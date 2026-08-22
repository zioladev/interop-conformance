// 4C: the profile-required qualification matrix. It fills only the required cells, shows evidence
// lineage per cell, and DERIVES the final status from profile logic — never a vote over cells.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import {
  buildQualificationMatrix, renderQualificationMatrix,
  TRAJECTORY_MULTI_PROVIDER_DUAL_LANE_V1 as DUAL,
} from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const load = (n: string): unknown => JSON.parse(readFileSync(join(here, 'fixtures', n), 'utf8'));
const REF = load('reference-multi-provider-report.json');
const REF_FAIL = load('reference-fail-multi-provider-report.json');
const NAT = load('native-multi-provider-report.json');

test('dual-lane matrix: both required lanes filled, all cells satisfied → QUALIFIED', async () => {
  const m = await buildQualificationMatrix(DUAL, [REF, NAT], { qualifiedAt: '2026-08-11T13:00:00Z' });
  assert.equal(m.status, 'qualified');
  assert.equal(m.rows.length, 2);
  assert.ok(m.rows.every((r) => r.status === 'satisfied'));
  assert.ok(m.rows.every((r) => r.cells.every((c) => c.verdict === 'held')));
});

test('every cell carries evidence lineage matching the manifest (auditable)', async () => {
  const m = await buildQualificationMatrix(DUAL, [REF, NAT]);
  for (const row of m.rows) {
    const laneRef = m.evidence.lanes.find((l) => l.lane === row.key)!;
    assert.deepEqual(row.lineage.reportHashes, laneRef.reportHashes);
    // Each cell's evidence hash is one of the row's evidence reports.
    for (const c of row.cells) assert.ok(row.lineage.reportHashes.includes(c.evidence!), `${row.key}/${c.requirement} cell evidence must come from the row's report`);
  }
  // The two lanes are filled by DIFFERENT reports (composition, not one report).
  assert.notEqual(m.rows[0]!.lineage.reportHashes[0], m.rows[1]!.lineage.reportHashes[0]);
});

// The hard rule: a cell is EVIDENCE, not a vote. One failing REQUIRED lane is not outvoted by an
// all-green sibling lane — the profile logic disqualifies.
test('a failing required lane is NOT outvoted by a fully-green lane → NOT_QUALIFIED', async () => {
  const m = await buildQualificationMatrix(DUAL, [REF_FAIL, NAT]);
  assert.equal(m.status, 'not_qualified');
  const ref = m.rows.find((r) => r.key === 'reference-lane')!;
  const nat = m.rows.find((r) => r.key === 'native-browser-lane')!;
  assert.equal(ref.status, 'failed', 'reference lane failed');
  assert.equal(nat.status, 'satisfied', 'native lane is fully green');
  // Green native cells do NOT flip the result: the required failing cell disqualifies.
  assert.equal(m.status, 'not_qualified');
});

test('a missing required lane → that column is N/A → INSUFFICIENT_EVIDENCE', async () => {
  const m = await buildQualificationMatrix(DUAL, [REF]); // native lane absent
  assert.equal(m.status, 'insufficient_evidence');
  const nat = m.rows.find((r) => r.key === 'native-browser-lane')!;
  assert.equal(nat.status, 'unevaluable');
  assert.equal(nat.lineage.reportHashes.length, 0);
  assert.ok(nat.cells.every((c) => c.verdict === 'unevaluable' && c.evidence === undefined));
});

test('render shows the grid, the "not a vote" note, and the derived status', async () => {
  const out = renderQualificationMatrix(await buildQualificationMatrix(DUAL, [REF, NAT]));
  assert.match(out, /Profile: trajectory\/multi-provider-dual-lane@1/);
  assert.match(out, /reference-lane/);
  assert.match(out, /native-browser-lane/);
  assert.match(out, /Evidence lineage:/);
  assert.match(out, /a cell is evidence, not a vote/);
  assert.match(out, /Status: QUALIFIED/);
});
