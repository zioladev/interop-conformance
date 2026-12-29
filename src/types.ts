// @zioladev/interop-conformance — core types (Phase IV: qualification).
//
// Phase IV JUDGES; it does not execute. It takes ALREADY-RECORDED evidence (Phase III's
// `provider-conformance-report/2`, or `/3` from interop-runtime 0.2.0) and evaluates it against a FROZEN, versioned interoperability
// PROFILE, producing a qualification result. It never re-executes a trajectory and never rewrites a
// lower layer's attribution — it only reads the closed report artifact.

/** A layer verdict, as recorded by the evidence generator (Phase II/III). Never re-derived here. */
export type Verdict = 'PASS' | 'FAIL';

/**
 * The attribution categories the evidence may name. Phase IV only READS these (to check a profile's
 * forbidden set); it never assigns or relabels them (D3). Kept as a broad string union so a report
 * from any conformant generator is readable. A `/3` report is additionally checked against the frozen
 * `/3` category list (REPORT_VOCABULARY_V3) and refused if it names anything else.
 */
export type AttributionCategory = string;

/**
 * The three-state qualification status (D2). `insufficient_evidence` is a first-class outcome — a
 * profile requirement that could not be evaluated from the available evidence is NEVER silently
 * treated as a failure (nor as a pass).
 */
export type QualificationStatus = 'qualified' | 'not_qualified' | 'insufficient_evidence';

/**
 * A single requirement's verdict (GPT's added law): a requirement can HOLD, FAIL, or be UNEVALUABLE
 * from the evidence present. `unevaluable` must never be mapped to `failed` — it rolls up to
 * `insufficient_evidence`, while `failed` rolls up to `not_qualified`.
 */
export type RequirementVerdict = 'held' | 'failed' | 'unevaluable';

/** The evaluation of one requirement against one lane's matched trajectory. */
export interface RequirementResult {
  /** The requirement id (its `kind`), for the record. */
  requirement: string;
  /** Which required lane this requirement was evaluated under. */
  lane: string;
  verdict: RequirementVerdict;
  detail: string;
  /**
   * The requirement→evidence mapping (4B): the `reportHash` of the SINGLE report whose evidence
   * produced this verdict. A lane's requirements are all satisfied by ONE report (or one group of
   * same-target repeated runs) — never stitched across reports (D8). Absent when the lane had no
   * matching report (the verdict is then `unevaluable`).
   */
  evidence?: string;
}

/** A typed evidence bundle: the reports to qualify against. Accepts raw parsed `/2` or `/3` report objects. */
export interface QualificationBundle {
  reports: unknown[];
}

/**
 * A provenance binding for one evidence report (D6). A qualification result means "qualified under
 * profile X against THIS evidence" — bound to the report's contract/generator versions, lane, the
 * providers involved, and a content hash of the report itself, so re-qualification is required when
 * any of that context changes.
 */
export interface EvidenceReportRef {
  reportVersion: string;
  reportGenerator: string;
  reportGeneratorVersion: string;
  lane: { runtimeId: string; browserVersion: string | null };
  trajectoryId: string;
  providerIds: string[];
  generatedAt: string;
  /** SHA-256 of the canonical (key-sorted) JSON of the report — binds this exact evidence. */
  reportHash: string;
}

/** Which report satisfied (or was evaluated for) a given required lane — the lane→evidence mapping. */
export interface LaneEvidence {
  lane: string;
  /** The report(s) evaluated for this lane. More than one only for same-target repeated runs. */
  reportHashes: string[];
  trajectoryId: string;
  providerIds: string[];
}

/** The manifest that binds a qualification result to the profile and the exact evidence it used. */
export interface EvidenceManifest {
  profileId: string;
  profileVersion: number;
  /** One ref per report that contributed a matched lane; the report hashes make the binding concrete. */
  reports: EvidenceReportRef[];
  /** Per required-lane, which evidence satisfied/was-evaluated-for it (the composition record, 4B). */
  lanes: LaneEvidence[];
  /** A hash over the sorted set of contributing report hashes — one stable id for the whole bundle. */
  bundleHash: string;
  /** Caller-supplied ISO timestamp (the pure core never reads the clock). Omitted when not provided. */
  qualifiedAt?: string;
}

/**
 * A bundle entry that was REFUSED: an unsupported version, a malformed report, or a `/3` value outside
 * the frozen vocabulary. It contributed nothing to the result (fail-closed); this records why.
 */
export interface RefusedEvidence {
  /** Position of the entry in the bundle passed to qualify(). */
  index: number;
  /** The version the entry declared, when it declared a string. */
  reportVersion?: string;
  reason: string;
}

/** The qualification result: status + the reasons, always accompanied by the evidence manifest. */
export interface QualificationResult {
  profile: string;
  profileVersion: number;
  status: QualificationStatus;
  /** Required-lane ids and unevaluable requirement ids that produced `insufficient_evidence`. */
  missing: string[];
  /** Requirements that definitively FAILED (only populated for `not_qualified`). */
  failures: RequirementResult[];
  /** Every requirement's per-lane verdict — the full evaluation record (held/failed/unevaluable). */
  requirements: RequirementResult[];
  /** Bundle entries that could not be read, with the reason (0.3.0). Never counted as evidence. */
  refused: RefusedEvidence[];
  evidence: EvidenceManifest;
}
