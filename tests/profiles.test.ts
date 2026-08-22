// Profiles are FROZEN, versioned DATA (D1/D5), and the `unevaluable` verdict is real: a requirement
// that cannot be computed from the evidence is insufficient_evidence, never a silent failure.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import {
  PROFILES, qualify,
  TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1 as REFERENCE,
  TRAJECTORY_MULTI_PROVIDER_NATIVE_V1 as NATIVE,
  type QualificationProfile,
} from '../src/index.ts';

const here = dirname(fileURLToPath(import.meta.url));
const NAT = JSON.parse(readFileSync(join(here, 'fixtures', 'native-multi-provider-report.json'), 'utf8'));

test('the two 4A profiles are frozen and registered under their versioned ids', async () => {
  for (const p of [REFERENCE, NATIVE]) {
    assert.ok(Object.isFrozen(p), `${p.id} must be frozen (criteria set before evaluation, D5)`);
    assert.match(p.id, /@\d+$/, 'id carries the version tag (D1)');
    assert.equal(PROFILES[p.id], p);
  }
  assert.deepEqual(Object.keys(PROFILES).sort(), ['trajectory/multi-provider-dual-lane@1', 'trajectory/multi-provider-native@1', 'trajectory/multi-provider-reference@1']);
});

test('the two profiles differ ONLY by required lane (that is what makes qualification profile-relative)', async () => {
  assert.deepEqual(REFERENCE.requirements, NATIVE.requirements);
  assert.notDeepEqual(REFERENCE.requiredLanes, NATIVE.requiredLanes);
});

test('requirements use only the closed vocabulary', async () => {
  const KINDS = new Set(['minProviders', 'terminalAttained', 'providerGrade', 'trajectoryConformance', 'carriedProvenance', 'noProviderOwnedFailure']);
  for (const p of Object.values(PROFILES)) for (const req of p.requirements) assert.ok(KINDS.has(req.kind), `unknown requirement kind ${req.kind}`);
});

// The carried-state honesty (deferred profile shape): `carriedProvenance: required` against a
// trajectory that carried nothing is UNEVALUABLE — `/2` can't tell "nothing to carry" from "carry
// failed" — so the status is insufficient_evidence, NOT not_qualified.
test('carriedProvenance:required on an empty-carried native report → UNEVALUABLE → insufficient_evidence', async () => {
  const carriedProfile: QualificationProfile = Object.freeze({
    id: 'trajectory/carried-state-native@0-draft',
    version: 0,
    title: 'draft',
    description: 'draft carried-state profile used to exercise the unevaluable path',
    requiredLanes: NATIVE.requiredLanes,
    requirements: [{ kind: 'carriedProvenance', mode: 'required' }],
    forbiddenFailures: [],
  }) as QualificationProfile;
  const r = await qualify(carriedProfile, [NAT]);
  assert.equal(r.status, 'insufficient_evidence');
  assert.equal(r.failures.length, 0, 'empty carried is NOT a failure');
  assert.equal(r.requirements.find((x) => x.requirement === 'carriedProvenance')?.verdict, 'unevaluable');
});
