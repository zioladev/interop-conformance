# Changelog

## 0.3.0 — 2026-12-28

### Added

- **Reads `provider-conformance-report/3`** (interop-runtime 0.2.0, runtime D46–D48) as well as `/2`.
  `SUPPORTED_REPORT_VERSIONS` is `['provider-conformance-report/2', 'provider-conformance-report/3']`.
- **`/3` vocabulary validation.** `REPORT_VOCABULARY_V3` re-declares the runtime's frozen `/3`
  vocabulary (copied exactly from interop-runtime 0.2.0 `REPORT_VOCABULARY`; not imported). A `/3`
  report whose leg outcome, disposition or first owner, attribution category, verdict or signal,
  invariant kind, or summary layer, verdict or note falls outside it is refused, with a reason naming
  the field. `/3` also requires `legs`, `carried`, `invariants`, `attribution` and `summary`.
- **Read-model:** `EvidenceTrajectory.legs` (both versions; shape-checked in `/2`, also vocabulary-checked in `/3`) and
  `EvidenceTrajectory.definitions` (`/3`, when the report carries it: each provider's `valid`,
  `violations`, `annotations`, `unchecked`). New types `EvidenceLeg`, `EvidenceDefinition`,
  `SupportedReportVersion`, `RefusedEvidence`.
- **`refused` on the result and the matrix:** each bundle entry that could not be read, with its index,
  declared version and reason. `renderQualificationResult` prints them under "Refused evidence:".

### Changed

- **`terminalAttained` under `/3` (D11).** A `/3` trajectory can be `trajectoryConformance: PASS` with
  `terminalAttained: false`. That is never attainment. A refusal (`provider_declined`), an
  execution-control stop, or any other recorded outcome makes the requirement `failed`, and the detail
  names each unattained leg's outcome and, when the report records no fault, says so; no fault is
  invented. When the only unattained legs are `execution_unverified`, the requirement is `unevaluable`
  (→ `insufficient_evidence`), because an unverified outcome is neither executed nor a failure.
- **Strict shape checks, both versions.** Every element the qualifier reads now has its shape
  checked, and a malformed one makes the report unreadable with a reason (refused, never counted as
  evidence). A provider entry must be an object with string `id` and `origin` (and a string
  `toolEndpoint` when present); it was coerced with `String()`, so a missing id read as
  `"undefined"`, and a `null` entry crashed `qualify()`. `route` must be a string, and each
  `carried` entry an object with a string `key`. In `/2`, legs, invariants and attribution entries
  are checked for the same fields as `/3` (without the `/3` vocabulary), and a missing summary is
  unreadable; it was read as provider PASS. Every committed `/2` and `/3` fixture still reads.
- An unsupported version is still refused (D10), and the reason now lists both supported versions.
- A `/2` run and a `/3` run of the same target remain one same-target group, so a `/3` refusal is not
  outvoted by a `/2` pass of the same journey.

### Not changed

- Well-formed `/2` reports read as in 0.2.0, and every 0.2.0 test passes unchanged. Malformed ones are
  now refused (see Changed).
- Profiles, the requirement vocabulary and the three-state rules are unchanged.
- `CONSUMED_REPORT_VERSION` keeps its value `provider-conformance-report/2` and is deprecated in favour
  of `SUPPORTED_REPORT_VERSIONS`.
- Still no runtime dependencies and no imports from other `@zioladev` packages.
