// The profile-required qualification MATRIX (Phase IV, 4C).
//
// A matrix is a STRUCTURING of a qualification result — it fills only the cells the profile requires
// (one per required lane × requirement), shows the EVIDENCE LINEAGE for each cell (which report hash
// filled it), and reports the SAME final status `qualify()` derived. It executes nothing and changes
// no lower-layer attribution.
//
// Hard rule (4C): a cell is EVIDENCE, not a vote. Green cells never "outvote" a disqualifying required
// cell — the final status follows the frozen profile logic (a required failure disqualifies), never a
// tally over cells. This is guaranteed structurally: `status` is copied from `qualify()`, and the
// renderer never counts cells.

import type { QualificationBundle, QualificationResult, RequirementVerdict, EvidenceManifest, RequirementResult } from './types.ts';
import type { QualificationProfile } from './profile.ts';
import { qualify, type QualifyOptions } from './qualify.ts';

export interface MatrixCell {
  requirement: string;
  verdict: RequirementVerdict;
  /** The report hash that produced this verdict (evidence lineage). Absent when the lane had no evidence. */
  evidence?: string;
  detail: string;
}

export type LaneStatus = 'satisfied' | 'failed' | 'unevaluable';

export interface MatrixRow {
  dimension: 'lane';
  key: string;
  /** The lane's evidence: the report(s) that filled this row, with their target identity. */
  lineage: { reportHashes: string[]; trajectoryId: string; providerIds: string[] };
  cells: MatrixCell[];
  status: LaneStatus;
}

export interface QualificationMatrix {
  profile: string;
  profileVersion: number;
  /** The final result — DERIVED from profile logic by qualify(), never a vote over cells. */
  status: QualificationResult['status'];
  /** The required axes actually filled (today: the lane axis). */
  dimensions: string[];
  /** One row per required lane; each row's cells are one requirement each, with evidence lineage. */
  rows: MatrixRow[];
  /** Cross-lane compatibility cells (lane `*`), when the profile composes >1 lane. */
  compatibility: MatrixCell[];
  /** Bundle entries refused as unreadable, copied from qualify() (0.3.0). */
  refused: QualificationResult['refused'];
  evidence: EvidenceManifest;
  qualifiedAt?: string;
}

const laneStatus = (cells: MatrixCell[]): LaneStatus =>
  cells.some((c) => c.verdict === 'failed') ? 'failed' : cells.some((c) => c.verdict === 'unevaluable') ? 'unevaluable' : 'satisfied';

/** Build the profile-required qualification matrix for a bundle. Fills ONLY the required cells (4C). */
export async function buildQualificationMatrix(profile: QualificationProfile, bundle: unknown[] | QualificationBundle, opts: QualifyOptions = {}): Promise<QualificationMatrix> {
  const result = await qualify(profile, bundle, opts);
  const byLane = (laneId: string): RequirementResult[] => result.requirements.filter((r) => r.lane === laneId);

  const rows: MatrixRow[] = profile.requiredLanes.map((lane) => {
    const cells: MatrixCell[] = byLane(lane.id).map((r) => ({ requirement: r.requirement, verdict: r.verdict, ...(r.evidence !== undefined ? { evidence: r.evidence } : {}), detail: r.detail }));
    const ev = result.evidence.lanes.find((l) => l.lane === lane.id);
    return {
      dimension: 'lane',
      key: lane.id,
      lineage: { reportHashes: ev?.reportHashes ?? [], trajectoryId: ev?.trajectoryId ?? '', providerIds: ev?.providerIds ?? [] },
      cells,
      status: laneStatus(cells),
    };
  });

  const compatibility: MatrixCell[] = result.requirements
    .filter((r) => r.lane === '*')
    .map((r) => ({ requirement: r.requirement, verdict: r.verdict, ...(r.evidence !== undefined ? { evidence: r.evidence } : {}), detail: r.detail }));

  return {
    profile: result.profile,
    profileVersion: result.profileVersion,
    status: result.status,
    dimensions: ['lane'],
    rows,
    compatibility,
    refused: result.refused,
    evidence: result.evidence,
    ...(opts.qualifiedAt !== undefined ? { qualifiedAt: opts.qualifiedAt } : {}),
  };
}

const MARK: Record<RequirementVerdict, string> = { held: 'PASS', failed: 'FAIL', unevaluable: 'N/A ' };
const STATUS_LABEL: Record<QualificationMatrix['status'], string> = { qualified: 'QUALIFIED', not_qualified: 'NOT QUALIFIED', insufficient_evidence: 'INSUFFICIENT EVIDENCE' };

/** Render the matrix as a requirement-row × lane-column grid, with per-lane evidence lineage. */
export function renderQualificationMatrix(m: QualificationMatrix): string {
  const lines: string[] = [`Profile: ${m.profile}`, ''];
  // Requirement rows are the union of requirement ids across lanes, in first-seen order.
  const reqOrder: string[] = [];
  for (const row of m.rows) for (const c of row.cells) if (!reqOrder.includes(c.requirement)) reqOrder.push(c.requirement);
  const reqWidth = Math.max('requirement'.length, ...reqOrder.map((r) => r.length));
  const colWidth = Math.max(6, ...m.rows.map((r) => r.key.length));

  lines.push(`${'requirement'.padEnd(reqWidth)}  ${m.rows.map((r) => r.key.padEnd(colWidth)).join('  ')}`);
  for (const req of reqOrder) {
    const cells = m.rows.map((row) => (MARK[row.cells.find((c) => c.requirement === req)?.verdict ?? 'unevaluable']).padEnd(colWidth));
    lines.push(`${req.padEnd(reqWidth)}  ${cells.join('  ')}`);
  }
  if (m.compatibility.length) {
    lines.push('');
    for (const c of m.compatibility) lines.push(`compatibility · ${c.requirement}: ${MARK[c.verdict].trim()} — ${c.detail}`);
  }
  lines.push('', 'Evidence lineage:');
  for (const row of m.rows) {
    const src = row.lineage.reportHashes.length ? `${row.lineage.trajectoryId} · ${row.lineage.reportHashes.map((h) => h.slice(0, 19) + '…').join(', ')}` : '(no matching evidence)';
    lines.push(`  ${row.key.padEnd(colWidth)}  ⇐ ${src}`);
  }
  lines.push(`  bundle: ${m.evidence.bundleHash.slice(0, 19)}…`);
  lines.push('', `Status: ${STATUS_LABEL[m.status]}   (profile logic — a cell is evidence, not a vote)`);
  if (m.status !== 'qualified') {
    const problems = m.rows.filter((r) => r.status !== 'satisfied').map((r) => `${r.key}:${r.status}`);
    if (problems.length) lines.push(`Lanes: ${problems.join(', ')}`);
  }
  return lines.join('\n');
}
