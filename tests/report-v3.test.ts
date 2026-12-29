// `provider-conformance-report/3` support (0.3.0). interop-runtime 0.2.0 emits `/3`:
// new leg outcomes (`provider_declined`, `execution_unverified`), the disposition `unknown`, and a
// per-provider `trajectories[].definitions` disclosure (D46–D48). The qualifier must read `/3`
// deliberately, keep reading `/2`, refuse anything else fail-closed, and never read a valid refusal,
// a control stop or an unverified outcome as attainment.
//
// Fixtures (tests/fixtures/reference-v3-*.json) are the reference runtime's own `/3` output for the
// scripted `order-then-pastry/3c-live` journey (interop-runtime 0.2.0, no model calls), committed as
// static JSON. This package does not depend on the runtime.
//
// The new exports are read through a namespace import so that, on code without them, each test fails
// on its own instead of the whole file failing to link.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import * as api from '../src/index.ts';
import {
  qualify, readEvidenceReport, renderQualificationResult,
  TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1 as REFERENCE,
} from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const load = (n: string): any => JSON.parse(readFileSync(join(here, 'fixtures', n), 'utf8'));
const REF2 = load('reference-multi-provider-report.json');
const REF3 = load('reference-v3-multi-provider-report.json');
const DECLINED3 = load('reference-v3-declined-multi-provider-report.json');
const STOPPED3 = load('reference-v3-control-stop-multi-provider-report.json');
const UNVERIFIED3 = load('reference-v3-unverified-multi-provider-report.json');

const V2 = 'provider-conformance-report/2';
const V3 = 'provider-conformance-report/3';
const verdictOf = (r: { requirements: Array<{ requirement: string; verdict: string; detail: string }> }, kind: string) => r.requirements.find((x) => x.requirement === kind);
const mutate = (base: any, fn: (r: any) => void): any => { const r = structuredClone(base); fn(r); return r; };
const FAULT_CATEGORIES = ['provider_definition', 'provider_runtime', 'browser_runtime', 'consumer_adapter', 'model_tool_selection', 'model_arguments', 'execution_bridge', 'provider_execution', 'evidence_contract', 'trajectory_orchestration'];

// ── Supported versions ────────────────────────────────────────────────────────────────────────────

test('V3-1 · the supported versions are explicitly /2 and /3', () => {
  assert.deepEqual((api as any).SUPPORTED_REPORT_VERSIONS, [V2, V3]);
  assert.ok(Object.isFrozen((api as any).SUPPORTED_REPORT_VERSIONS));
});

test('V3-2 · a /3 report is read', () => {
  const r = readEvidenceReport(REF3);
  assert.equal(r.ok, true, r.ok ? '' : r.reason);
  if (r.ok) {
    assert.equal(r.report.reportVersion, V3);
    assert.equal(r.report.reportGeneratorVersion, '0.2.0');
    assert.deepEqual(r.report.trajectories[0]!.legs.map((l) => l.outcome), ['executed', 'executed']);
  }
});

test('V3-3 · a passing /3 report qualifies and the manifest records that /3 was read', async () => {
  const r = await qualify(REFERENCE, [REF3]);
  assert.equal(r.status, 'qualified', JSON.stringify(r.requirements));
  assert.equal(r.evidence.reports.length, 1);
  assert.equal(r.evidence.reports[0]!.reportVersion, V3);
});

test('V3-4 · a /2 report is still read, and the manifest records that /2 was read', async () => {
  const read = readEvidenceReport(REF2);
  assert.equal(read.ok, true);
  if (read.ok) assert.equal(read.report.trajectories[0]!.definitions, undefined, '/2 carries no definitions');
  const r = await qualify(REFERENCE, [REF2]);
  assert.equal(r.status, 'qualified');
  assert.equal(r.evidence.reports[0]!.reportVersion, V2);
});

test('V3-5 · an unknown version (/4) is refused fail-closed, with a reason that names what is supported', async () => {
  const v4 = mutate(REF3, (x) => { x.reportVersion = 'provider-conformance-report/4'; });
  const read = readEvidenceReport(v4);
  assert.equal(read.ok, false);
  if (!read.ok) {
    assert.match(read.reason, /unsupported report version "provider-conformance-report\/4"/);
    assert.match(read.reason, /provider-conformance-report\/2/);
    assert.match(read.reason, /provider-conformance-report\/3/);
  }
  const r = await qualify(REFERENCE, [v4]);
  assert.equal(r.status, 'insufficient_evidence', 'refused evidence is never a pass and never a failure');
  assert.equal(r.failures.length, 0);
  assert.deepEqual(r.missing, ['reference-lane']);
  const refused = (r as any).refused as Array<{ index: number; reportVersion?: string; reason: string }>;
  assert.equal(refused?.length, 1, 'the refusal is recorded in the result');
  assert.equal(refused[0]!.index, 0);
  assert.equal(refused[0]!.reportVersion, 'provider-conformance-report/4');
  assert.match(refused[0]!.reason, /unsupported report version/);
});

test('V3-6 · a refused report is shown in the rendered result; a readable one names its version', async () => {
  const v4 = mutate(REF3, (x) => { x.reportVersion = 'provider-conformance-report/4'; });
  const out = renderQualificationResult(await qualify(REFERENCE, [REF3, v4]));
  assert.match(out, /Status: QUALIFIED/);
  assert.match(out, /provider-conformance-report\/3/);
  assert.match(out, /Refused evidence:/);
  assert.match(out, /#1 .*unsupported report version "provider-conformance-report\/4"/);
});

// ── The frozen /3 vocabulary ──────────────────────────────────────────────────────────────────────

test('V3-7 · the /3 vocabulary is re-declared here, frozen, with the /3 additions', () => {
  const v = (api as any).REPORT_VOCABULARY_V3;
  assert.ok(v, 'REPORT_VOCABULARY_V3 is exported');
  assert.equal(v.reportVersion, V3);
  assert.ok(Object.isFrozen(v) && Object.isFrozen(v.outcomes) && Object.isFrozen(v.dispositions));
  for (const o of ['provider_declined', 'execution_unverified', 'stopped_by_execution_control']) assert.ok(v.outcomes.includes(o), o);
  assert.ok(v.dispositions.includes('unknown'));
  assert.deepEqual([...v.verdicts], ['PASS', 'WARN', 'FAIL', 'NOT_REACHED']);
  assert.deepEqual([...v.attributionCategories], FAULT_CATEGORIES);
});

const OUT_OF_VOCABULARY: Array<[string, (r: any) => void, RegExp]> = [
  ['an unknown leg outcome', (r) => { r.trajectories[0].legs[0].outcome = 'executed_probably'; }, /trajectories\[0\]\.legs\[0\]\.outcome/],
  ['an unknown leg disposition', (r) => { r.trajectories[0].legs[1].disposition = 'partially'; }, /trajectories\[0\]\.legs\[1\]\.disposition/],
  ['an unknown leg firstOwner', (r) => { r.trajectories[0].legs[0].firstOwner = 'the_weather'; }, /trajectories\[0\]\.legs\[0\]\.firstOwner/],
  ['an unknown attribution category', (r) => { r.trajectories[0].attribution.push({ category: 'model_mood', verdict: 'FAIL', signal: 'model_decision', detail: 'x' }); }, /trajectories\[0\]\.attribution\[0\]\.category/],
  ['an unknown attribution verdict', (r) => { r.trajectories[0].attribution.push({ category: 'model_arguments', verdict: 'MAYBE', signal: 'normalized_arguments', detail: 'x' }); }, /trajectories\[0\]\.attribution\[0\]\.verdict/],
  ['an unknown attribution signal', (r) => { r.trajectories[0].attribution.push({ category: 'model_arguments', verdict: 'FAIL', signal: 'vibes', detail: 'x' }); }, /trajectories\[0\]\.attribution\[0\]\.signal/],
  ['an unknown invariant kind', (r) => { r.trajectories[0].invariants[0].kind = 'probably_fine'; }, /trajectories\[0\]\.invariants\[0\]\.kind/],
  ['an unknown summary verdict', (r) => { r.summary.byLayer.provider = 'MAYBE'; }, /summary\.byLayer\.provider/],
  ['an unknown summary layer', (r) => { r.summary.byLayer.weather = 'FAIL'; }, /summary\.byLayer\.weather/],
];

for (const [label, fn, field] of OUT_OF_VOCABULARY) {
  test(`V3-8 · a /3 report carrying ${label} is refused fail-closed, naming the field`, async () => {
    assert.equal(readEvidenceReport(REF3).ok, true, 'the unmutated /3 report reads');
    const bad = mutate(REF3, fn);
    const read = readEvidenceReport(bad);
    assert.equal(read.ok, false);
    if (!read.ok) {
      assert.match(read.reason, field);
      assert.match(read.reason, /outside the frozen provider-conformance-report\/3 vocabulary/);
    }
    const r = await qualify(REFERENCE, [bad]);
    assert.equal(r.status, 'insufficient_evidence');
    assert.equal(r.failures.length, 0);
    assert.equal((r as any).refused?.length, 1);
  });
}

test('V3-9 · a /3 report without legs is refused (the vocabulary cannot be checked)', () => {
  assert.equal(readEvidenceReport(REF3).ok, true, 'the unmutated /3 report reads');
  const read = readEvidenceReport(mutate(REF3, (r) => { delete r.trajectories[0].legs; }));
  assert.equal(read.ok, false);
  if (!read.ok) assert.match(read.reason, /trajectories\[0\]\.legs/);
});

test('V3-10 · in-vocabulary /3 values that /2 never used are accepted (WARN, NOT_REACHED)', () => {
  const r = mutate(REF3, (x) => {
    x.trajectories[0].attribution.push({ category: 'evidence_contract', verdict: 'NOT_REACHED', signal: 'evidence', detail: 'x' });
    x.summary.byLayer.evidence_contract = 'WARN';
  });
  const read = readEvidenceReport(r);
  assert.equal(read.ok, true, read.ok ? '' : read.reason);
});

// ── Refusals, control stops and unverified outcomes are not attainment, and nobody's fault ────────

test('V3-11 · a /3 refusal (PASS, terminalAttained false) does not qualify as attaining the objective and invents no fault', async () => {
  const t = DECLINED3.trajectories[0];
  assert.equal(t.trajectoryConformance, 'PASS');
  assert.equal(t.terminalAttained, false);
  assert.equal(t.legs[0].outcome, 'provider_declined');

  const r = await qualify(REFERENCE, [DECLINED3]);
  assert.equal(r.status, 'not_qualified', 'the objective was not attained');
  assert.deepEqual(r.failures.map((f) => f.requirement), ['terminalAttained'], 'the only failed requirement is attainment');
  assert.match(verdictOf(r, 'terminalAttained')!.detail, /provider_declined/);
  assert.match(verdictOf(r, 'terminalAttained')!.detail, /no fault/);
  // No fault is invented: conformance, provider grade and provider ownership all hold.
  assert.equal(verdictOf(r, 'trajectoryConformance')!.verdict, 'held');
  assert.equal(verdictOf(r, 'providerGrade')!.verdict, 'held');
  assert.equal(verdictOf(r, 'noProviderOwnedFailure')!.verdict, 'held');
  for (const f of r.failures) for (const cat of FAULT_CATEGORIES) assert.doesNotMatch(f.detail, new RegExp(`\\b${cat}\\b`), `no fault category named in ${f.detail}`);
  const read = readEvidenceReport(DECLINED3);
  assert.ok(read.ok && read.report.trajectories[0]!.attribution.length === 0, 'the read-model adds no attribution');
});

test('V3-12 · a correct execution-control stop does not qualify as attainment and invents no fault', async () => {
  const r = await qualify(REFERENCE, [STOPPED3]);
  assert.equal(r.status, 'not_qualified');
  assert.deepEqual(r.failures.map((f) => f.requirement), ['terminalAttained']);
  assert.match(verdictOf(r, 'terminalAttained')!.detail, /stopped_by_execution_control/);
  assert.equal(verdictOf(r, 'trajectoryConformance')!.verdict, 'held');
  assert.equal(verdictOf(r, 'providerGrade')!.verdict, 'held');
});

test('V3-13 · an unverified outcome is never read as executed or attained: attainment is unevaluable', async () => {
  const t = UNVERIFIED3.trajectories[0];
  assert.equal(t.legs[1].outcome, 'execution_unverified');
  assert.equal(t.legs[1].disposition, 'unknown');

  const r = await qualify(REFERENCE, [UNVERIFIED3]);
  assert.equal(r.evidence.reports.length, 1, 'the /3 report was read, not dropped');
  assert.ok(!r.missing.includes('reference-lane'), 'the lane is present');
  assert.equal(verdictOf(r, 'terminalAttained')!.verdict, 'unevaluable');
  assert.match(verdictOf(r, 'terminalAttained')!.detail, /execution_unverified/);
  assert.ok(r.missing.includes('reference-lane:terminalAttained'));
  assert.equal(r.status, 'insufficient_evidence', 'unknown is neither a pass nor a failure');
  assert.equal(r.failures.length, 0);
});

test('V3-14 · /2 and /3 runs of the same target stay one group: a /3 refusal is not outvoted by a /2 pass', async () => {
  const r = await qualify(REFERENCE, [REF2, DECLINED3]);
  assert.equal(r.status, 'not_qualified');
  assert.equal(r.evidence.lanes[0]!.reportHashes.length, 2, 'both runs are recorded');
  assert.deepEqual(r.evidence.reports.map((x) => x.reportVersion).sort(), [V2, V3]);
});

// ── Definitions ───────────────────────────────────────────────────────────────────────────────────

test('V3-15 · /3 definitions are carried through the read-model', () => {
  const read = readEvidenceReport(REF3);
  assert.equal(read.ok, true);
  if (read.ok) {
    assert.deepEqual(read.report.trajectories[0]!.definitions, REF3.trajectories[0].definitions);
    assert.deepEqual(read.report.trajectories[0]!.definitions!.map((d) => d.providerId), ['cafe', 'bakery']);
  }
});

test('V3-16 · a /3 report with malformed definitions is refused', () => {
  assert.equal(readEvidenceReport(REF3).ok, true, 'the unmutated /3 report reads');
  const read = readEvidenceReport(mutate(REF3, (r) => { r.trajectories[0].definitions[0].unchecked = 'type at place_order'; }));
  assert.equal(read.ok, false);
  if (!read.ok) assert.match(read.reason, /trajectories\[0\]\.definitions\[0\]\.unchecked/);
});

test('V3-17 · a /3 report without definitions still reads (the field is carried when present)', () => {
  const read = readEvidenceReport(mutate(REF3, (r) => { delete r.trajectories[0].definitions; }));
  assert.equal(read.ok, true, read.ok ? '' : read.reason);
  if (read.ok) assert.equal(read.report.trajectories[0]!.definitions, undefined);
});
