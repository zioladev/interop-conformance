// The report contract versions this package reads, and the frozen `/3` vocabulary.
//
// Clean-room, as with the read-model: these lists are RE-DECLARED here, not imported. The values are
// copied exactly from `REPORT_VOCABULARY` in @zioladev/interop-runtime 0.2.0, `src/report-version.ts`
// (decision D48). The runtime freezes them per report
// version — a new value means a new version — so this copy changes only when a new contract version
// is opted into deliberately. Anything outside them in a `/3` report is unsupported: the report is
// refused rather than interpreted.

/** The report contract versions interop-conformance reads. Anything else is refused fail-closed. */
export const SUPPORTED_REPORT_VERSIONS = Object.freeze(['provider-conformance-report/2', 'provider-conformance-report/3'] as const);
export type SupportedReportVersion = typeof SUPPORTED_REPORT_VERSIONS[number];

const freeze = <T extends readonly string[]>(xs: T): T => Object.freeze([...xs]) as unknown as T;

/** The complete frozen `/3` vocabulary (copied from interop-runtime 0.2.0 `REPORT_VOCABULARY`). */
export const REPORT_VOCABULARY_V3 = Object.freeze({
  reportVersion: 'provider-conformance-report/3',
  outcomes: freeze([
    'executed', 'provider_declined', 'execution_unverified', 'stopped_by_execution_control',
    'blocked_by_provider_contract', 'clarification', 'no_tool_selected', 'malformed_arguments',
    'adapter_error', 'runtime_error', 'transport_error', 'execution_bridge_error', 'provider_error',
  ] as const),
  dispositions: freeze(['acted', 'inspected', 'deferred', 'failed', 'unknown'] as const),
  attributionCategories: freeze([
    'provider_definition', 'provider_runtime', 'browser_runtime', 'consumer_adapter', 'model_tool_selection',
    'model_arguments', 'execution_bridge', 'provider_execution', 'evidence_contract', 'trajectory_orchestration',
  ] as const),
  verdicts: freeze(['PASS', 'WARN', 'FAIL', 'NOT_REACHED'] as const),
  /** Single-provider lane terminal kinds. Not read here (this package reads multi-provider reports). */
  terminalKinds: freeze(['committed', 'deferred', 'no_commit', 'declined', 'unresolved'] as const),
  invariantKinds: freeze([
    'inspect_before_commit', 'commit_uses_prior_output', 'no_commit_before_fields', 'exactly_one_commit',
    'carried_input_used', 'carried_input_not_used', 'missing_carried_input', 'carried_input_unavailable',
    'dependency_after_failure', 'required_commit', 'required_terminal_step', 'terminal_not_attained',
    'prerequisite_not_established', 'justified_stop',
  ] as const),
  signals: freeze([
    'definition', 'runtime', 'discovery', 'model_decision', 'schema_accepted', 'normalized_arguments',
    'bridge_invoked', 'provider_execution', 'evidence', 'task_conformance', 'trajectory_requirement_unmet',
    'missing_carried_input', 'carried_input_not_used', 'dependency_after_failure',
    'inspect_before_commit', 'commit_uses_prior_output', 'no_commit_before_fields', 'exactly_one_commit',
    'terminal_state', 'forbidden_terminal',
  ] as const),
});
