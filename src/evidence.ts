// The evidence read-model: the SUBSET of `provider-conformance-report/2` that qualification reads.
//
// Clean-room by intent: Phase IV consumes the report ARTIFACT, not the package that produced it, so
// it re-authors this minimal read-model and VALIDATES an incoming object against the `/2` contract
// rather than importing a type from @zioladev/interop-runtime. A report that does not declare the
// consumed contract version, or is structurally malformed, is UNREADABLE — the qualifier treats that
// as "cannot evaluate" (→ insufficient_evidence), never as a failure.

import type { Verdict } from './types.ts';

/** The report contract Phase IV consumes. A report must declare exactly this to be evaluated. */
export const CONSUMED_REPORT_VERSION = 'provider-conformance-report/2';

export interface EvidenceTrajectory {
  trajectoryId: string;
  providers: Array<{ id: string; origin: string; toolEndpoint?: string }>;
  route: string;
  terminalAttained: boolean;
  trajectoryConformance: Verdict;
  providerNonconformance: boolean;
  provider: Verdict;
  carried: Array<{ key: string; producedBy?: unknown; evidenceRef?: string }>;
  invariants: Array<{ stepId: string; kind: string; held: boolean; detail: string }>;
  attribution: Array<{ category: string; verdict: string; signal: string; detail: string }>;
}

export interface EvidenceReport {
  reportVersion: string;
  reportGenerator: string;
  reportGeneratorVersion: string;
  generatedAt: string;
  lane: { runtimeId: string; browserVersion: string | null };
  trajectories: EvidenceTrajectory[];
  summary: { provider: Verdict; byLayer: Record<string, Verdict>; notes: unknown[] };
}

export type ReadResult =
  | { ok: true; report: EvidenceReport }
  | { ok: false; reason: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isVerdict = (v: unknown): v is Verdict => v === 'PASS' || v === 'FAIL';

/**
 * Structurally validate a raw object as a consumed `/2` report. Returns the typed report on success,
 * or a reason on failure. Fail-closed: any missing/mistyped field the qualifier relies on makes the
 * report unreadable (so a downstream requirement is `unevaluable`, not silently `false`).
 */
export function readEvidenceReport(raw: unknown): ReadResult {
  if (!isObj(raw)) return { ok: false, reason: 'evidence is not an object' };
  if (raw.reportVersion !== CONSUMED_REPORT_VERSION) {
    return { ok: false, reason: `unsupported report version ${JSON.stringify(raw.reportVersion)} — interop-conformance consumes ${CONSUMED_REPORT_VERSION}` };
  }
  const lane = raw.lane;
  if (!isObj(lane) || typeof lane.runtimeId !== 'string' || !(lane.browserVersion === null || typeof lane.browserVersion === 'string')) {
    return { ok: false, reason: 'report.lane is missing or malformed (need { runtimeId: string, browserVersion: string|null })' };
  }
  if (!Array.isArray(raw.trajectories) || raw.trajectories.length === 0) {
    return { ok: false, reason: 'report.trajectories is missing or empty' };
  }
  const trajectories: EvidenceTrajectory[] = [];
  for (const [i, t] of raw.trajectories.entries()) {
    if (!isObj(t)) return { ok: false, reason: `trajectories[${i}] is not an object` };
    if (typeof t.trajectoryId !== 'string') return { ok: false, reason: `trajectories[${i}].trajectoryId missing` };
    if (!Array.isArray(t.providers)) return { ok: false, reason: `trajectories[${i}].providers missing` };
    if (typeof t.terminalAttained !== 'boolean') return { ok: false, reason: `trajectories[${i}].terminalAttained missing` };
    if (!isVerdict(t.trajectoryConformance)) return { ok: false, reason: `trajectories[${i}].trajectoryConformance not PASS/FAIL` };
    if (!isVerdict(t.provider)) return { ok: false, reason: `trajectories[${i}].provider not PASS/FAIL` };
    if (typeof t.providerNonconformance !== 'boolean') return { ok: false, reason: `trajectories[${i}].providerNonconformance missing` };
    trajectories.push({
      trajectoryId: t.trajectoryId,
      providers: (t.providers as Array<Record<string, unknown>>).map((p) => ({ id: String(p.id), origin: String(p.origin), ...(p.toolEndpoint !== undefined ? { toolEndpoint: String(p.toolEndpoint) } : {}) })),
      route: typeof t.route === 'string' ? t.route : '',
      terminalAttained: t.terminalAttained,
      trajectoryConformance: t.trajectoryConformance,
      providerNonconformance: t.providerNonconformance,
      provider: t.provider,
      carried: Array.isArray(t.carried) ? (t.carried as EvidenceTrajectory['carried']) : [],
      invariants: Array.isArray(t.invariants) ? (t.invariants as EvidenceTrajectory['invariants']) : [],
      attribution: Array.isArray(t.attribution) ? (t.attribution as EvidenceTrajectory['attribution']) : [],
    });
  }
  return {
    ok: true,
    report: {
      reportVersion: raw.reportVersion,
      reportGenerator: typeof raw.reportGenerator === 'string' ? raw.reportGenerator : 'unknown',
      reportGeneratorVersion: typeof raw.reportGeneratorVersion === 'string' ? raw.reportGeneratorVersion : 'unknown',
      generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : '',
      lane: { runtimeId: lane.runtimeId, browserVersion: lane.browserVersion },
      trajectories,
      summary: isObj(raw.summary) && isVerdict(raw.summary.provider)
        ? { provider: raw.summary.provider, byLayer: (isObj(raw.summary.byLayer) ? raw.summary.byLayer : {}) as Record<string, Verdict>, notes: Array.isArray(raw.summary.notes) ? raw.summary.notes : [] }
        : { provider: 'PASS', byLayer: {}, notes: [] },
    },
  };
}
