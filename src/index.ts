// @zioladev/interop-conformance — public surface (Phase IV: qualification).
//
// The interoperability QUALIFICATION layer. It takes already-recorded Phase III evidence
// (`provider-conformance-report/2` or `/3`) and evaluates it against a FROZEN, versioned interoperability
// PROFILE, producing a three-state result — `qualified` / `not_qualified` / `insufficient_evidence` —
// bound to the exact evidence by content hash. It executes nothing and never rewrites a lower layer's
// attribution. Package family: provider-tools (declare) · provider-conformance (measure) ·
// interop-runtime (execute) · interop-conformance (qualify). Clean-room: imports nothing from any
// other package; it validates the report CONTRACT rather than depending on its generator.

export type {
  Verdict,
  AttributionCategory,
  QualificationStatus,
  RequirementVerdict,
  RequirementResult,
  QualificationBundle,
  EvidenceReportRef,
  LaneEvidence,
  EvidenceManifest,
  QualificationResult,
  RefusedEvidence,
} from './types.ts';

export { CONSUMED_REPORT_VERSION, SUPPORTED_REPORT_VERSIONS, REPORT_VOCABULARY_V3, readEvidenceReport } from './evidence.ts';
export type { EvidenceReport, EvidenceTrajectory, EvidenceLeg, EvidenceDefinition, ReadResult, SupportedReportVersion } from './evidence.ts';

export { canonicalJson, sha256, setSha256Digest } from './hash.ts';
export type { Sha256Digest } from './hash.ts';

export type { QualificationProfile, LaneMatcher, Requirement, CrossLaneCompatibility } from './profile.ts';
export {
  PROFILES,
  TRAJECTORY_MULTI_PROVIDER_REFERENCE_V1,
  TRAJECTORY_MULTI_PROVIDER_NATIVE_V1,
  TRAJECTORY_MULTI_PROVIDER_DUAL_LANE_V1,
} from './profile.ts';

export { qualify } from './qualify.ts';
export type { QualifyOptions } from './qualify.ts';

export { renderQualificationResult } from './render.ts';

export { buildQualificationMatrix, renderQualificationMatrix } from './matrix.ts';
export type { QualificationMatrix, MatrixRow, MatrixCell, LaneStatus } from './matrix.ts';
