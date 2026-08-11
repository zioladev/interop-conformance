// Qualification profiles: FROZEN, versioned interoperability contracts (D1, D5).
//
// A profile is DATA, not code — a closed vocabulary of lane matchers + requirements — so it is
// serializable, comparable, and frozen before any evaluation. There is no universal "WebMCP PASS"
// (D1): qualification is always relative to a named, versioned profile. Profiles are `Object.freeze`d
// so an evaluator cannot mutate criteria after seeing a run.

import type { AttributionCategory } from './types.ts';

/**
 * Which evidence lane a profile requires. Matched against a report's `lane.runtimeId` (exact or
 * prefix) and, optionally, a native-browser surface (the report's `browserVersion` names it NATIVE).
 * Absence of a matching lane in the bundle is `insufficient_evidence`, never failure (D2).
 */
export interface LaneMatcher {
  /** Human id used in `missing[]` when this lane is absent (e.g. 'native-browser-lane'). */
  id: string;
  runtimeId: string;
  match: 'exact' | 'prefix';
  /** When true, the matched report's `browserVersion` must name a NATIVE surface (no shim/polyfill). */
  requireNativeBrowser?: boolean;
}

/**
 * A single, declarative requirement evaluated against the trajectory in a matched lane. Closed union:
 * every kind maps to a specific `/2` field, so a profile never encodes arbitrary logic.
 */
export type Requirement =
  | { kind: 'minProviders'; n: number }
  | { kind: 'terminalAttained' }
  | { kind: 'providerGrade'; verdict: 'PASS' }
  | { kind: 'trajectoryConformance'; verdict: 'PASS' }
  | { kind: 'carriedProvenance'; mode: 'validIfPresent' | 'required' }
  | { kind: 'noProviderOwnedFailure' };

/**
 * Compatibility a profile requires ACROSS its lanes when composing evidence from several reports (4B).
 * Guards GPT's anti-merge law: you may satisfy different lanes with different reports, but only if the
 * profile says those reports are semantically the same target. Both default false — lanes compose
 * independently (a "coverage" profile), and each lane is still satisfied atomically by one report.
 */
export interface CrossLaneCompatibility {
  /** The reports satisfying each required lane must share the same `trajectoryId`. */
  sameTrajectory?: boolean;
  /** The reports satisfying each required lane must share the same set of provider ids. */
  sameProviders?: boolean;
}

export interface QualificationProfile {
  /** Stable identity including the version tag, e.g. "trajectory/multi-provider-native@1". */
  id: string;
  /** Frozen version. A new version is a new profile (D1/D5/D6). */
  version: number;
  title: string;
  description: string;
  /** Lanes that MUST be present in the evidence bundle. Each is matched independently. */
  requiredLanes: LaneMatcher[];
  /** Requirements evaluated against the trajectory found in EACH required lane. */
  requirements: Requirement[];
  /** Attribution categories whose presence is disqualifying (→ not_qualified). Others are allowed variation. */
  forbiddenFailures: AttributionCategory[];
  /** Cross-lane compatibility, checked only when the profile has more than one required lane (4B). */
  crossLaneCompatibility?: CrossLaneCompatibility;
}

const REFERENCE_LANE: LaneMatcher = { id: 'reference-lane', runtimeId: 'reference-runtime', match: 'prefix' };
const NATIVE_LANE: LaneMatcher = { id: 'native-browser-lane', runtimeId: 'chrome-webmcp', match: 'exact', requireNativeBrowser: true };

// The shared requirement set for the 4A multi-provider profiles: an ordered ≥2-provider trajectory
// that attains terminal, conforms, keeps carried-state provenance valid where present, and carries no
// provider-OWNED failure. The ONLY thing that differs between the two profiles is the required lane —
// which is precisely what makes qualification profile-relative.
const MULTI_PROVIDER_REQUIREMENTS: Requirement[] = [
  { kind: 'minProviders', n: 2 },
  { kind: 'terminalAttained' },
  { kind: 'trajectoryConformance', verdict: 'PASS' },
  { kind: 'providerGrade', verdict: 'PASS' },
  { kind: 'carriedProvenance', mode: 'validIfPresent' },
  { kind: 'noProviderOwnedFailure' },
];

/** `trajectory/multi-provider-reference@1` — qualifies a multi-provider trajectory on the reference lane. */
export const TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1: QualificationProfile = Object.freeze({
  id: 'trajectory/multi-provider-reference@1',
  version: 1,
  title: 'Multi-provider trajectory (reference lane)',
  description: 'An ordered trajectory across ≥2 independent providers that attains terminal state and conforms, measured on the deterministic reference runtime.',
  requiredLanes: [REFERENCE_LANE],
  requirements: MULTI_PROVIDER_REQUIREMENTS,
  forbiddenFailures: [],
}) as QualificationProfile;

/** `trajectory/multi-provider-native@1` — the SAME requirements, but the evidence must be on the NATIVE browser lane. */
export const TRAJECTORY_MULTI_PROVIDER_NATIVE_V1: QualificationProfile = Object.freeze({
  id: 'trajectory/multi-provider-native@1',
  version: 1,
  title: 'Multi-provider trajectory (native WebMCP lane)',
  description: 'The same multi-provider trajectory requirements, but qualified only on evidence from a native `document.modelContext` (WebMCP) browser host — no shim/polyfill.',
  requiredLanes: [NATIVE_LANE],
  requirements: MULTI_PROVIDER_REQUIREMENTS,
  forbiddenFailures: [],
}) as QualificationProfile;

/**
 * `trajectory/multi-provider-dual-lane@1` (4B) — multi-provider trajectory execution demonstrated on
 * BOTH the reference lane AND the native WebMCP lane. A composition profile: each lane must be
 * independently, atomically qualified by its own report (no partial-truth merging, D8). It does NOT
 * require the same journey on both lanes (`sameTrajectory` is not set) — it asserts lane COVERAGE, not
 * journey portability. A stricter portability profile (sameTrajectory: true) is deferred until we hold
 * the same trajectory's evidence on both lanes.
 */
export const TRAJECTORY_MULTI_PROVIDER_DUAL_LANE_V1: QualificationProfile = Object.freeze({
  id: 'trajectory/multi-provider-dual-lane@1',
  version: 1,
  title: 'Multi-provider trajectory (reference + native lanes)',
  description: 'A qualifying multi-provider trajectory demonstrated independently on BOTH the reference runtime and a native document.modelContext browser host. Each lane is satisfied atomically by its own report; evidence is never stitched across reports.',
  requiredLanes: [REFERENCE_LANE, NATIVE_LANE],
  requirements: MULTI_PROVIDER_REQUIREMENTS,
  forbiddenFailures: [],
  crossLaneCompatibility: { sameProviders: false, sameTrajectory: false },
}) as QualificationProfile;

/** The shipped, frozen profile registry (4A + 4B). */
export const PROFILES: Readonly<Record<string, QualificationProfile>> = Object.freeze({
  [TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1.id]: TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1,
  [TRAJECTORY_MULTI_PROVIDER_NATIVE_V1.id]: TRAJECTORY_MULTI_PROVIDER_NATIVE_V1,
  [TRAJECTORY_MULTI_PROVIDER_DUAL_LANE_V1.id]: TRAJECTORY_MULTI_PROVIDER_DUAL_LANE_V1,
});
