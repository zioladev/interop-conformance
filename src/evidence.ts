// The evidence read-model: the SUBSET of a trajectory report that qualification reads.
//
// Clean-room by intent: Phase IV consumes the report ARTIFACT, not the package that produced it, so
// it re-authors this minimal read-model and VALIDATES an incoming object against the report contract
// rather than importing a type from @zioladev/interop-runtime. A report that does not declare a
// supported contract version, is structurally malformed, or (for `/3`) carries a value outside the
// frozen `/3` vocabulary is UNREADABLE — the qualifier treats that as "cannot evaluate"
// (→ insufficient_evidence) and records why, never as a failure.
//
// Two versions are read (0.3.0):
//   • `provider-conformance-report/2` — read exactly as 0.2.0 read it. Its leg/attribution values are
//     not checked against a vocabulary (0.2.0 never did); `legs` is carried when present.
//   • `provider-conformance-report/3` — read strictly: `legs`, `carried`, `invariants`, `attribution`
//     and `summary` are required, every closed-vocabulary value is checked against
//     REPORT_VOCABULARY_V3, and `definitions` (D47/D48) is validated and carried when present.

import type { Verdict } from './types.ts';
import { REPORT_VOCABULARY_V3, SUPPORTED_REPORT_VERSIONS, type SupportedReportVersion } from './report-vocabulary.ts';

export { SUPPORTED_REPORT_VERSIONS, REPORT_VOCABULARY_V3 } from './report-vocabulary.ts';
export type { SupportedReportVersion } from './report-vocabulary.ts';

/**
 * The report contract 0.2.0 consumed exclusively.
 * @deprecated Since 0.3.0 two versions are read; use SUPPORTED_REPORT_VERSIONS. Kept, unchanged in
 * value, so existing callers comparing against it are not silently redirected to `/3`.
 */
export const CONSUMED_REPORT_VERSION = 'provider-conformance-report/2';

const V3 = 'provider-conformance-report/3';

/** One leg of a multi-provider trajectory, as the report records it. */
export interface EvidenceLeg {
  stepId: string;
  providerId: string;
  transitionReady: boolean;
  /** The leg's derived outcome (`/3`: one of REPORT_VOCABULARY_V3.outcomes). */
  outcome: string;
  /** The leg's disposition (`/3`: one of REPORT_VOCABULARY_V3.dispositions, incl. `unknown`). */
  disposition: string;
  /** The first attribution category charged on the leg, or `none`. */
  firstOwner: string;
  providerNonconformance: boolean;
}

/** A provider's definition disclosures as measured on the run (`/3`, D47). */
export interface EvidenceDefinition {
  providerId: string;
  valid: boolean;
  violations: string[];
  annotations: string[];
  unchecked: string[];
}

export interface EvidenceTrajectory {
  trajectoryId: string;
  providers: Array<{ id: string; origin: string; toolEndpoint?: string }>;
  route: string;
  terminalAttained: boolean;
  trajectoryConformance: Verdict;
  providerNonconformance: boolean;
  provider: Verdict;
  /** Per-leg outcomes. Required and shape-checked in both versions; vocabulary-checked in `/3`. */
  legs: EvidenceLeg[];
  /** `/3` only, when the report carries it: one entry per provider. Absent otherwise. */
  definitions?: EvidenceDefinition[];
  carried: Array<{ key: string; producedBy?: unknown; evidenceRef?: string }>;
  invariants: Array<{ stepId: string; kind: string; held: boolean; detail: string }>;
  attribution: Array<{ category: string; verdict: string; signal: string; detail: string }>;
}

export interface EvidenceReport {
  /** The contract version the report declared — one of SUPPORTED_REPORT_VERSIONS. */
  reportVersion: SupportedReportVersion;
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
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

class Unreadable extends Error {}
const refuse = (reason: string): never => { throw new Unreadable(reason); };

const VOCAB = REPORT_VOCABULARY_V3;
const OWNERS: readonly string[] = [...VOCAB.attributionCategories, 'none'];
const LAYERS: readonly string[] = [...VOCAB.attributionCategories, 'provider'];

const inVocabulary = (path: string, value: unknown, allowed: readonly string[]): void => {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    refuse(`${path} ${JSON.stringify(value)} is outside the frozen ${V3} vocabulary`);
  }
};

/** `/3`: the per-leg record, every closed value checked. */
function readLegsV3(at: string, raw: unknown): EvidenceLeg[] {
  if (!Array.isArray(raw)) return refuse(`${at}.legs missing (required in ${V3})`);
  return raw.map((l, j) => {
    const p = `${at}.legs[${j}]`;
    if (!isObj(l)) return refuse(`${p} is not an object`);
    if (typeof l.stepId !== 'string' || typeof l.providerId !== 'string') return refuse(`${p} needs stepId and providerId strings`);
    if (typeof l.transitionReady !== 'boolean' || typeof l.providerNonconformance !== 'boolean') return refuse(`${p} needs transitionReady and providerNonconformance booleans`);
    inVocabulary(`${p}.outcome`, l.outcome, VOCAB.outcomes);
    inVocabulary(`${p}.disposition`, l.disposition, VOCAB.dispositions);
    inVocabulary(`${p}.firstOwner`, l.firstOwner, OWNERS);
    return {
      stepId: l.stepId, providerId: l.providerId, transitionReady: l.transitionReady,
      outcome: l.outcome as string, disposition: l.disposition as string, firstOwner: l.firstOwner as string,
      providerNonconformance: l.providerNonconformance,
    };
  });
}

/** `/3`: definition disclosures, when present. Malformed is unreadable, never silently dropped. */
function readDefinitionsV3(at: string, raw: unknown): EvidenceDefinition[] {
  if (!Array.isArray(raw)) return refuse(`${at}.definitions is not an array`);
  return raw.map((d, j) => {
    const p = `${at}.definitions[${j}]`;
    if (!isObj(d)) return refuse(`${p} is not an object`);
    if (typeof d.providerId !== 'string') return refuse(`${p}.providerId missing`);
    if (typeof d.valid !== 'boolean') return refuse(`${p}.valid not a boolean`);
    for (const k of ['violations', 'annotations', 'unchecked'] as const) if (!isStringArray(d[k])) refuse(`${p}.${k} is not a string array`);
    return { providerId: d.providerId, valid: d.valid, violations: [...(d.violations as string[])], annotations: [...(d.annotations as string[])], unchecked: [...(d.unchecked as string[])] };
  });
}

/** `/3`: carried, invariants and attribution are required arrays; kinds/categories/verdicts/signals are checked. */
function checkRecordsV3(at: string, t: Record<string, unknown>): void {
  for (const k of ['carried', 'invariants', 'attribution'] as const) if (!Array.isArray(t[k])) refuse(`${at}.${k} missing (required in ${V3})`);
  (t.invariants as unknown[]).forEach((inv, j) => {
    const p = `${at}.invariants[${j}]`;
    if (!isObj(inv) || typeof inv.stepId !== 'string' || typeof inv.held !== 'boolean' || typeof inv.detail !== 'string') refuse(`${p} is malformed (need stepId, kind, held, detail)`);
    inVocabulary(`${p}.kind`, (inv as Record<string, unknown>).kind, VOCAB.invariantKinds);
  });
  (t.attribution as unknown[]).forEach((a, j) => {
    const p = `${at}.attribution[${j}]`;
    if (!isObj(a) || typeof a.detail !== 'string') refuse(`${p} is malformed (need category, verdict, signal, detail)`);
    const e = a as Record<string, unknown>;
    inVocabulary(`${p}.category`, e.category, VOCAB.attributionCategories);
    inVocabulary(`${p}.verdict`, e.verdict, VOCAB.verdicts);
    inVocabulary(`${p}.signal`, e.signal, VOCAB.signals);
  });
}

/** `/3`: the summary is required and its layers, verdicts and notes are checked. */
function readSummaryV3(raw: unknown): EvidenceReport['summary'] {
  if (!isObj(raw)) return refuse(`summary missing (required in ${V3})`);
  if (!isVerdict(raw.provider)) return refuse('summary.provider not PASS/FAIL');
  if (!isObj(raw.byLayer)) return refuse('summary.byLayer missing');
  for (const [layer, v] of Object.entries(raw.byLayer)) {
    inVocabulary(`summary.byLayer.${layer} (layer)`, layer, LAYERS);
    inVocabulary(`summary.byLayer.${layer}`, v, VOCAB.verdicts);
  }
  if (!Array.isArray(raw.notes)) return refuse('summary.notes missing');
  raw.notes.forEach((n, j) => {
    const p = `summary.notes[${j}]`;
    if (!isObj(n)) return refuse(`${p} is not an object`);
    inVocabulary(`${p}.layer`, n.layer, VOCAB.attributionCategories);
    inVocabulary(`${p}.verdict`, n.verdict, VOCAB.verdicts);
    inVocabulary(`${p}.signal`, n.signal, VOCAB.signals);
  });
  return { provider: raw.provider, byLayer: raw.byLayer as Record<string, Verdict>, notes: raw.notes };
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';

/** Both versions: every provider entry is an object with string id and origin. Never coerced. */
function readProviders(at: string, raw: unknown): EvidenceTrajectory['providers'] {
  if (!Array.isArray(raw)) return refuse(`${at}.providers missing`);
  return raw.map((pr, j) => {
    const p = `${at}.providers[${j}]`;
    if (!isObj(pr)) return refuse(`${p} is not an object`);
    if (!isStr(pr.id) || !isStr(pr.origin)) return refuse(`${p} needs id and origin strings`);
    if (pr.toolEndpoint !== undefined && !isStr(pr.toolEndpoint)) return refuse(`${p}.toolEndpoint is not a string`);
    return { id: pr.id, origin: pr.origin, ...(pr.toolEndpoint !== undefined ? { toolEndpoint: pr.toolEndpoint } : {}) };
  });
}

/** Both versions: carried is a required array of { key: string, producedBy?, evidenceRef?: string }. */
function readCarried(at: string, raw: unknown): EvidenceTrajectory['carried'] {
  if (!Array.isArray(raw)) return refuse(`${at}.carried missing`);
  return raw.map((c, j) => {
    const p = `${at}.carried[${j}]`;
    if (!isObj(c)) return refuse(`${p} is not an object`);
    if (!isStr(c.key)) return refuse(`${p}.key is not a string`);
    if (c.evidenceRef !== undefined && !isStr(c.evidenceRef)) return refuse(`${p}.evidenceRef is not a string`);
    // producedBy is kept as written; qualify judges whether it is valid provenance.
    return { key: c.key, ...(c.producedBy !== undefined ? { producedBy: c.producedBy } : {}), ...(c.evidenceRef !== undefined ? { evidenceRef: c.evidenceRef } : {}) };
  });
}

/** `/2`: the same element shapes as `/3`, without the `/3` vocabulary (its values are not frozen). */
function readLegsV2(at: string, raw: unknown): EvidenceLeg[] {
  if (!Array.isArray(raw)) return refuse(`${at}.legs is not an array`);
  return raw.map((l, j) => {
    const p = `${at}.legs[${j}]`;
    if (!isObj(l)) return refuse(`${p} is not an object`);
    if (!isStr(l.stepId) || !isStr(l.providerId)) return refuse(`${p} needs stepId and providerId strings`);
    if (!isBool(l.transitionReady) || !isBool(l.providerNonconformance)) return refuse(`${p} needs transitionReady and providerNonconformance booleans`);
    if (!isStr(l.outcome) || !isStr(l.disposition) || !isStr(l.firstOwner)) return refuse(`${p} needs outcome, disposition and firstOwner strings`);
    return { stepId: l.stepId, providerId: l.providerId, transitionReady: l.transitionReady, outcome: l.outcome, disposition: l.disposition, firstOwner: l.firstOwner, providerNonconformance: l.providerNonconformance };
  });
}

function checkRecordsV2(at: string, t: Record<string, unknown>): void {
  for (const k of ['invariants', 'attribution'] as const) if (!Array.isArray(t[k])) refuse(`${at}.${k} is not an array`);
  (t.invariants as unknown[]).forEach((inv, j) => {
    if (!isObj(inv) || !isStr(inv.stepId) || !isStr(inv.kind) || !isBool(inv.held) || !isStr(inv.detail)) refuse(`${at}.invariants[${j}] is malformed (need stepId, kind, held, detail)`);
  });
  (t.attribution as unknown[]).forEach((a, j) => {
    if (!isObj(a) || !isStr(a.category) || !isStr(a.verdict) || !isStr(a.signal) || !isStr(a.detail)) refuse(`${at}.attribution[${j}] is malformed (need category, verdict, signal, detail)`);
  });
}

/** `/2`: the summary is required; a missing one is unreadable, never a default PASS. */
function readSummaryV2(raw: unknown): EvidenceReport['summary'] {
  if (!isObj(raw)) return refuse('summary missing');
  if (!isVerdict(raw.provider)) return refuse('summary.provider not PASS/FAIL');
  if (!isObj(raw.byLayer)) return refuse('summary.byLayer missing');
  for (const [layer, v] of Object.entries(raw.byLayer)) if (!isVerdict(v)) refuse(`summary.byLayer.${layer} not PASS/FAIL`);
  if (!Array.isArray(raw.notes)) return refuse('summary.notes missing');
  return { provider: raw.provider, byLayer: raw.byLayer as Record<string, Verdict>, notes: raw.notes };
}

/**
 * Structurally validate a raw object as a supported trajectory report (`/2` or `/3`). Returns the
 * typed report on success, or a reason on failure. Fail-closed: any missing/mistyped field the
 * qualifier relies on — and, for `/3`, any value outside the frozen vocabulary — makes the report
 * unreadable (so a downstream requirement is `unevaluable`, not silently `false`).
 */
export function readEvidenceReport(raw: unknown): ReadResult {
  try {
    return { ok: true, report: read(raw) };
  } catch (e) {
    if (e instanceof Unreadable) return { ok: false, reason: e.message };
    throw e;
  }
}

function read(raw: unknown): EvidenceReport {
  if (!isObj(raw)) return refuse('evidence is not an object');
  const version = raw.reportVersion;
  if (!(SUPPORTED_REPORT_VERSIONS as readonly unknown[]).includes(version)) {
    return refuse(`unsupported report version ${JSON.stringify(version)} — interop-conformance reads ${SUPPORTED_REPORT_VERSIONS.join(', ')}`);
  }
  const reportVersion = version as SupportedReportVersion;
  const v3 = reportVersion === V3;
  const lane = raw.lane;
  if (!isObj(lane) || typeof lane.runtimeId !== 'string' || !(lane.browserVersion === null || typeof lane.browserVersion === 'string')) {
    return refuse('report.lane is missing or malformed (need { runtimeId: string, browserVersion: string|null })');
  }
  if (!Array.isArray(raw.trajectories) || raw.trajectories.length === 0) {
    return refuse('report.trajectories is missing or empty');
  }
  const trajectories: EvidenceTrajectory[] = [];
  for (const [i, t] of raw.trajectories.entries()) {
    const at = `trajectories[${i}]`;
    if (!isObj(t)) return refuse(`${at} is not an object`);
    if (typeof t.trajectoryId !== 'string') return refuse(`${at}.trajectoryId missing`);
    const providers = readProviders(at, t.providers);
    if (!isStr(t.route)) return refuse(`${at}.route is not a string`);
    if (typeof t.terminalAttained !== 'boolean') return refuse(`${at}.terminalAttained missing`);
    if (!isVerdict(t.trajectoryConformance)) return refuse(`${at}.trajectoryConformance not PASS/FAIL`);
    if (!isVerdict(t.provider)) return refuse(`${at}.provider not PASS/FAIL`);
    if (typeof t.providerNonconformance !== 'boolean') return refuse(`${at}.providerNonconformance missing`);
    const carried = readCarried(at, t.carried);
    let legs: EvidenceLeg[];
    let definitions: EvidenceDefinition[] | undefined;
    if (v3) {
      legs = readLegsV3(at, t.legs);
      checkRecordsV3(at, t);
      if (t.definitions !== undefined) definitions = readDefinitionsV3(at, t.definitions);
    } else {
      legs = readLegsV2(at, t.legs);
      checkRecordsV2(at, t);
    }
    trajectories.push({
      trajectoryId: t.trajectoryId,
      providers,
      route: t.route,
      terminalAttained: t.terminalAttained,
      trajectoryConformance: t.trajectoryConformance,
      providerNonconformance: t.providerNonconformance,
      provider: t.provider,
      legs,
      ...(definitions !== undefined ? { definitions } : {}),
      carried,
      invariants: t.invariants as EvidenceTrajectory['invariants'],
      attribution: t.attribution as EvidenceTrajectory['attribution'],
    });
  }
  const summary: EvidenceReport['summary'] = v3
    ? readSummaryV3(raw.summary)
    : readSummaryV2(raw.summary);
  return {
    reportVersion,
    reportGenerator: typeof raw.reportGenerator === 'string' ? raw.reportGenerator : 'unknown',
    reportGeneratorVersion: typeof raw.reportGeneratorVersion === 'string' ? raw.reportGeneratorVersion : 'unknown',
    generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : '',
    lane: { runtimeId: lane.runtimeId, browserVersion: lane.browserVersion },
    trajectories,
    summary,
  };
}
