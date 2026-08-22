// qualify() — the pure qualification evaluator (Phase IV, 4A + 4B composition).
//
// It folds ALREADY-RECORDED evidence over a FROZEN profile and returns a three-state result. It runs
// nothing, calls no model/tool/browser, and never rewrites a lower layer's attribution (D3/D4). It
// reads the clock never — `qualifiedAt` is caller-supplied. The laws, in code:
//   • Missing lane / uncomputable requirement ⇒ `unevaluable` ⇒ insufficient_evidence, never `false`
//     (D2 + D7). A definitive `failed` ⇒ not_qualified, and dominates unevaluable.
//   • Evidence binding (D6): every result carries a manifest hashing each contributing report + a
//     bundle hash; each requirement maps to the SINGLE report that produced its verdict.
//   • Anti-merge (D8, 4B): a required lane's ENTIRE requirement set is satisfied by ONE report (or one
//     group of same-target repeated runs). Evidence is never stitched across reports to manufacture a
//     stronger claim than any single report supports. Same-target repeated runs cannot be cherry-picked
//     (a failure among them stands). Cross-lane composition is gated by the profile's compatibility.

import type {
  QualificationResult, QualificationBundle, RequirementResult, RequirementVerdict,
  EvidenceManifest, EvidenceReportRef, LaneEvidence,
} from './types.ts';
import type { QualificationProfile, LaneMatcher, Requirement } from './profile.ts';
import { readEvidenceReport, type EvidenceReport, type EvidenceTrajectory } from './evidence.ts';
import { sha256 } from './hash.ts';

export interface QualifyOptions {
  /** Caller-supplied ISO timestamp recorded in the manifest. The core never reads the clock. */
  qualifiedAt?: string;
}

interface Readable { raw: unknown; report: EvidenceReport; hash: string }
const RANK: Record<RequirementVerdict, number> = { held: 0, unevaluable: 1, failed: 2 };

const laneMatches = (m: LaneMatcher, report: EvidenceReport): boolean => {
  const rid = report.lane.runtimeId;
  const idOk = m.match === 'exact' ? rid === m.runtimeId : rid.startsWith(m.runtimeId);
  if (!idOk) return false;
  if (m.requireNativeBrowser) return typeof report.lane.browserVersion === 'string' && /native/i.test(report.lane.browserVersion);
  return true;
};

const providerIdsOf = (r: EvidenceReport): string[] => [...new Set(r.trajectories.flatMap((t) => t.providers.map((p) => p.id)))].sort();
const trajIdOf = (r: EvidenceReport): string => r.trajectories[0]!.trajectoryId;
const targetKey = (r: EvidenceReport): string => `${trajIdOf(r)}::${providerIdsOf(r).join(',')}`;

const carriedProvenanceValid = (t: EvidenceTrajectory): boolean =>
  t.carried.every((c) => {
    const p = c.producedBy as { stepId?: unknown; providerId?: unknown; toolName?: unknown } | undefined;
    return !!p && typeof p.stepId === 'string' && typeof p.providerId === 'string' && typeof p.toolName === 'string';
  });

/** Evaluate one requirement against one trajectory. */
function evalRequirement(req: Requirement, t: EvidenceTrajectory): { verdict: RequirementVerdict; detail: string } {
  switch (req.kind) {
    case 'minProviders':
      return t.providers.length >= req.n ? { verdict: 'held', detail: `${t.providers.length} providers ≥ ${req.n}` } : { verdict: 'failed', detail: `${t.providers.length} providers < required ${req.n}` };
    case 'terminalAttained':
      return t.terminalAttained ? { verdict: 'held', detail: 'terminal state attained' } : { verdict: 'failed', detail: 'terminal state not attained' };
    case 'trajectoryConformance':
      return t.trajectoryConformance === req.verdict ? { verdict: 'held', detail: `trajectoryConformance=${t.trajectoryConformance}` } : { verdict: 'failed', detail: `trajectoryConformance=${t.trajectoryConformance}, required ${req.verdict}` };
    case 'providerGrade':
      return t.provider === req.verdict ? { verdict: 'held', detail: `provider grade=${t.provider}` } : { verdict: 'failed', detail: `provider grade=${t.provider}, required ${req.verdict}` };
    case 'noProviderOwnedFailure':
      return t.providerNonconformance === false ? { verdict: 'held', detail: 'no provider-owned failure' } : { verdict: 'failed', detail: 'a provider-owned failure is recorded (providerNonconformance=true)' };
    case 'carriedProvenance':
      if (req.mode === 'validIfPresent') {
        return carriedProvenanceValid(t) ? { verdict: 'held', detail: t.carried.length ? `${t.carried.length} carried value(s), all provenanced` : 'no carried values (vacuously valid)' } : { verdict: 'failed', detail: 'a carried value lacks valid provenance' };
      }
      if (t.carried.length === 0) return { verdict: 'unevaluable', detail: 'carried state required, but evidence records no carried values and no publish declarations — cannot tell "nothing to carry" from "carry failed"' };
      return carriedProvenanceValid(t) ? { verdict: 'held', detail: `${t.carried.length} carried value(s), all provenanced` } : { verdict: 'failed', detail: 'a carried value lacks valid provenance' };
  }
}

/** Worst verdict for one requirement across a report's trajectories (failed ≻ unevaluable ≻ held). */
function combineTrajectories(req: Requirement, report: EvidenceReport): { verdict: RequirementVerdict; detail: string } {
  let worst: { verdict: RequirementVerdict; detail: string } = { verdict: 'held', detail: 'held for all trajectories' };
  for (const t of report.trajectories) {
    const r = evalRequirement(req, t);
    if (RANK[r.verdict] > RANK[worst.verdict]) worst = r;
  }
  return worst;
}

/** Does the report carry any of the profile's forbidden attribution categories? */
const forbiddenHit = (report: EvidenceReport, cats: string[]): string | null => {
  for (const cat of cats) if (report.trajectories.some((t) => t.attribution.some((a) => a.category === cat))) return cat;
  return null;
};

interface GroupEval {
  key: string;
  hashes: string[];
  trajectoryId: string;
  providerIds: string[];
  requirements: RequirementResult[];
  satisfies: boolean;
}

/**
 * Evaluate one same-target GROUP (repeated runs of the same trajectory/providers on a lane). A
 * requirement's verdict is the WORST across the group's reports — a same-target run that fails cannot
 * be cherry-picked away by a sibling that passed. `evidence` maps each verdict to the exact report
 * that produced it.
 */
function evalGroup(laneId: string, group: Readable[], profile: QualificationProfile): GroupEval {
  const sorted = [...group].sort((a, b) => a.hash.localeCompare(b.hash));
  const rep = sorted[0]!.hash;
  const results: RequirementResult[] = [];
  for (const req of profile.requirements) {
    let worst: { verdict: RequirementVerdict; detail: string } = { verdict: 'held', detail: 'held' };
    let worstHash = rep;
    for (const member of sorted) {
      const r = combineTrajectories(req, member.report);
      if (RANK[r.verdict] > RANK[worst.verdict]) { worst = r; worstHash = member.hash; }
    }
    results.push({ requirement: req.kind, lane: laneId, verdict: worst.verdict, detail: worst.detail, evidence: worstHash });
  }
  for (const cat of profile.forbiddenFailures) {
    const hitMember = sorted.find((m) => forbiddenHit(m.report, [cat]));
    results.push({ requirement: `forbiddenFailure:${cat}`, lane: laneId, verdict: hitMember ? 'failed' : 'held', detail: hitMember ? `disqualifying attribution category '${cat}' present` : `attribution category '${cat}' absent`, evidence: (hitMember ?? sorted[0]!).hash });
  }
  const satisfies = results.every((r) => r.verdict === 'held');
  return { key: targetKey(sorted[0]!.report), hashes: sorted.map((m) => m.hash), trajectoryId: trajIdOf(sorted[0]!.report), providerIds: providerIdsOf(sorted[0]!.report), requirements: results, satisfies };
}

function reportRef(r: Readable): EvidenceReportRef {
  return {
    reportVersion: r.report.reportVersion,
    reportGenerator: r.report.reportGenerator,
    reportGeneratorVersion: r.report.reportGeneratorVersion,
    lane: r.report.lane,
    trajectoryId: trajIdOf(r.report),
    providerIds: providerIdsOf(r.report),
    generatedAt: r.report.generatedAt,
    reportHash: r.hash,
  };
}

/**
 * Qualify an evidence bundle against a frozen profile.
 *
 * @param profile a frozen QualificationProfile (criteria set BEFORE evaluation — D5).
 * @param bundle  raw `provider-conformance-report/2` objects, as an array or a { reports } bundle.
 */
export async function qualify(profile: QualificationProfile, bundle: unknown[] | QualificationBundle, opts: QualifyOptions = {}): Promise<QualificationResult> {
  const reports = Array.isArray(bundle) ? bundle : bundle.reports;
  const readable: Readable[] = [];
  for (const raw of reports) {
    const r = readEvidenceReport(raw);
    if (r.ok) readable.push({ raw, report: r.report, hash: await sha256(raw) });
  }
  const byHash = new Map(readable.map((r) => [r.hash, r]));

  const requirements: RequirementResult[] = [];
  const missing: string[] = [];
  const laneEvidence: LaneEvidence[] = [];
  const laneQualified = new Map<string, boolean>();

  for (const lane of profile.requiredLanes) {
    const matches = readable.filter((x) => laneMatches(lane, x.report));
    if (matches.length === 0) {
      missing.push(lane.id);
      laneQualified.set(lane.id, false);
      laneEvidence.push({ lane: lane.id, reportHashes: [], trajectoryId: '', providerIds: [] });
      for (const req of profile.requirements) requirements.push({ requirement: req.kind, lane: lane.id, verdict: 'unevaluable', detail: `required lane '${lane.id}' absent from evidence` });
      continue;
    }
    // Group same-target repeated runs; evaluate each group atomically (no cross-report stitching, D8).
    const groups = new Map<string, Readable[]>();
    for (const m of matches) { const k = targetKey(m.report); (groups.get(k) ?? groups.set(k, []).get(k)!).push(m); }
    const evals = [...groups.values()].map((g) => evalGroup(lane.id, g, profile)).sort((a, b) => a.key.localeCompare(b.key));
    const satisfying = evals.filter((e) => e.satisfies);
    // Deterministic choice: prefer a satisfying group; else surface a group that FAILED (so the failure
    // shows), else the first group. Ties broken by target key (already sorted).
    const chosen = satisfying[0] ?? evals.find((e) => e.requirements.some((r) => r.verdict === 'failed')) ?? evals[0]!;
    for (const r of chosen.requirements) {
      requirements.push(r);
      if (r.verdict === 'unevaluable') missing.push(`${lane.id}:${r.requirement}`);
    }
    laneEvidence.push({ lane: lane.id, reportHashes: chosen.hashes, trajectoryId: chosen.trajectoryId, providerIds: chosen.providerIds });
    laneQualified.set(lane.id, chosen.satisfies);
  }

  // Cross-lane compatibility (4B): only when the profile composes >1 lane AND declares compatibility,
  // and only meaningful once each required lane is INDIVIDUALLY qualified. If the chosen evidence for
  // the lanes is incompatible, the COMPOSED claim cannot be made — that is insufficient_evidence
  // (we lack compatible evidence), never a merged qualification.
  const compat = profile.crossLaneCompatibility;
  if (compat && profile.requiredLanes.length > 1 && [...laneQualified.values()].every(Boolean)) {
    const chosenLanes = laneEvidence.filter((l) => l.reportHashes.length > 0);
    if (compat.sameTrajectory && new Set(chosenLanes.map((l) => l.trajectoryId)).size > 1) {
      requirements.push({ requirement: 'crossLaneCompatibility:sameTrajectory', lane: '*', verdict: 'unevaluable', detail: `lanes qualified on DIFFERENT trajectories (${[...new Set(chosenLanes.map((l) => l.trajectoryId))].join(', ')}); the profile requires the same trajectory across lanes — no compatible composed evidence` });
      missing.push('cross-lane-compatibility:sameTrajectory');
    }
    if (compat.sameProviders && new Set(chosenLanes.map((l) => l.providerIds.join(','))).size > 1) {
      requirements.push({ requirement: 'crossLaneCompatibility:sameProviders', lane: '*', verdict: 'unevaluable', detail: 'lanes qualified with DIFFERENT provider sets; the profile requires matching provider identities across lanes' });
      missing.push('cross-lane-compatibility:sameProviders');
    }
  }

  const failures = requirements.filter((r) => r.verdict === 'failed');
  const status = failures.length > 0
    ? 'not_qualified'
    : requirements.some((r) => r.verdict === 'unevaluable')
      ? 'insufficient_evidence'
      : 'qualified';

  const contributingHashes = [...new Set(laneEvidence.flatMap((l) => l.reportHashes))].sort();
  const manifest: EvidenceManifest = {
    profileId: profile.id,
    profileVersion: profile.version,
    reports: contributingHashes.map((h) => reportRef(byHash.get(h)!)),
    lanes: laneEvidence,
    bundleHash: await sha256(contributingHashes),
    ...(opts.qualifiedAt !== undefined ? { qualifiedAt: opts.qualifiedAt } : {}),
  };

  return { profile: profile.id, profileVersion: profile.version, status, missing: [...new Set(missing)], failures, requirements, evidence: manifest };
}
