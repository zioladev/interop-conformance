// A plain-text rendering of a qualification result — the human-readable artifact. It reports the
// per-requirement verdicts and the three-state status, and names the evidence (lane + report hash)
// the result is bound to. Never a badge (D-no-badges): it always shows WHAT was evaluated against
// WHICH evidence, so "qualified" can never float free of its context.

import type { QualificationResult, RequirementVerdict } from './types.ts';

const MARK: Record<RequirementVerdict, string> = { held: 'PASS', failed: 'FAIL', unevaluable: 'N/A ' };
const STATUS_LABEL: Record<QualificationResult['status'], string> = {
  qualified: 'QUALIFIED',
  not_qualified: 'NOT QUALIFIED',
  insufficient_evidence: 'INSUFFICIENT EVIDENCE',
};

export function renderQualificationResult(result: QualificationResult): string {
  const lines: string[] = [];
  lines.push(`Profile: ${result.profile}`);
  const lanes = result.evidence.reports.map((r) => `${r.lane.runtimeId}${r.lane.browserVersion ? ` (${r.lane.browserVersion.split('—')[0]!.trim()})` : ''}`);
  lines.push(`Evidence lane(s): ${lanes.length ? lanes.join(', ') : '(none matched)'}`);
  lines.push('');
  const width = Math.max(0, ...result.requirements.map((r) => `${r.requirement} @ ${r.lane}`.length));
  for (const r of result.requirements) {
    lines.push(`  ${`${r.requirement} @ ${r.lane}`.padEnd(width)}  ${MARK[r.verdict]}  ${r.detail}`);
  }
  lines.push('');
  lines.push(`Status: ${STATUS_LABEL[result.status]}`);
  if (result.missing.length) lines.push(`Missing: ${result.missing.join(', ')}`);
  if (result.failures.length) lines.push(`Failed: ${result.failures.map((f) => `${f.requirement}@${f.lane}`).join(', ')}`);
  if (result.refused.length) {
    lines.push('Refused evidence:');
    for (const r of result.refused) lines.push(`  - #${r.index}${r.reportVersion ? ` ${r.reportVersion}` : ''}: ${r.reason}`);
  }
  if (result.evidence.reports.length) {
    lines.push('Evidence:');
    for (const r of result.evidence.reports) {
      lines.push(`  - ${r.reportGenerator}@${r.reportGeneratorVersion} · ${r.reportVersion} · ${r.trajectoryId} · ${r.reportHash.slice(0, 19)}…`);
    }
  }
  return lines.join('\n');
}
