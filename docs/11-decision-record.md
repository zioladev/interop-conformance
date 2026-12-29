# Decision record — @zioladev/interop-conformance (Phase IV: qualification)

Phase IV takes the evidence Phases II–III already produce and turns it into a disciplined **judgment**
layer. It qualifies an implementation against a declared interoperability **profile** across required
evidence lanes. It executes nothing and reinterprets nothing.

## Phase IV thesis

> Phase II attributes *what happened*. Phase III *executes* trajectories. Phase IV evaluates whether an
> implementation satisfies a **declared interoperability profile** across required evidence lanes —
> producing `qualified`, `not_qualified`, or `insufficient_evidence`, bound to the exact evidence used.

## The laws (frozen before building)

- **D1 — Qualification is profile-relative, never universal.** There is no generic "WebMCP compliant"
  result. A result names a specific, versioned profile.
- **D2 — Missing evidence is not failure.** Absent lanes / uncomputable requirements yield
  `insufficient_evidence`. An `unevaluable` requirement is never mapped to `false` (nor to `true`).
- **D3 — Phase IV never rewrites lower-layer attribution.** If Phase II/III recorded a browser-runtime
  or model-owned fault, Phase IV may report `not_qualified` for the profile but must not relabel that as
  a provider fault. (Proven: a failing reference trajectory is `not_qualified` while `providerGrade`
  and `noProviderOwnedFailure` both still hold.)
- **D4 — Qualification evaluates evidence; it does not execute.** No model, tool, or browser is run.
- **D5 — Profile criteria are frozen before evaluation.** Profiles are `Object.freeze`d declarative
  data; criteria cannot move after seeing a run.
- **D6 — Qualification is bound to its evidence context.** The result carries an evidence manifest that
  hashes each report and records report/generator/profile versions, lane, and providers. A new
  provider/browser/model/profile version conceptually requires re-qualification.
- **D7 — A requirement distinguishes "failed" from "could not be evaluated."** Per-requirement verdicts
  are `held` / `failed` / `unevaluable`. `failed` ⇒ `not_qualified` (and dominates); `unevaluable` ⇒
  `insufficient_evidence`. Nobody maps an unknown to `false`.
- **D8 — Aggregation may satisfy a requirement with evidence from another report, but it may never merge
  two partial truths into a stronger claim that neither report independently supports (4B).** A required
  lane's ENTIRE requirement set is satisfied by ONE report (or one group of same-target repeated runs) —
  evidence is never stitched across reports. Same-target repeated runs cannot be cherry-picked (a failure
  among them stands). Cross-lane composition is gated by the profile's declared compatibility (same
  trajectory / provider identities where required); incompatible evidence is `insufficient_evidence`, not
  a fused qualification.
- **D9 — A matrix cell is evidence, not a vote (4C).** The matrix fills only the cells the profile
  requires and shows each cell's evidence lineage, but the final status follows the frozen profile logic —
  a disqualifying required cell disqualifies. Green cells never outvote it; qualification is never a tally
  over cells.
- **D10 — The report versions read are named, and anything else is refused (0.3.0).** The qualifier reads
  `provider-conformance-report/2` and `provider-conformance-report/3` (`SUPPORTED_REPORT_VERSIONS`) and
  nothing else. `/2` is read exactly as 0.2.0 read it. `/3` is read strictly: `legs`, `carried`,
  `invariants`, `attribution` and `summary` are required, and every closed value (leg outcome,
  disposition and first owner; attribution category, verdict and signal; invariant kind; summary layer,
  verdict and note) must be in the frozen `/3` vocabulary, re-declared here from interop-runtime 0.2.0's
  `REPORT_VOCABULARY` (runtime D48) rather than imported. An unsupported version, a malformed report or an
  out-of-vocabulary value makes the report unreadable: it contributes nothing, its lane stays absent
  (`insufficient_evidence`, D2), and the result's `refused` list records its bundle index, declared
  version and reason. A `/2` and a `/3` run of the same target are one same-target group (D8), so neither
  version's verdict can outvote the other's.
- **D11 — Trajectory PASS is not attainment, and unknown is not executed (0.3.0).** Under `/3` a
  trajectory can be `trajectoryConformance: PASS` with `terminalAttained: false`: a valid provider
  refusal (`provider_declined`), a correct execution-control stop, or an outcome with no verified
  execution (`execution_unverified`, disposition `unknown`) is nobody's fault but is not attainment.
  The `terminalAttained` requirement never holds for such a trajectory. When the report's
  `terminal_not_attained` legs are a refusal, a stop or any other recorded outcome, the requirement
  `failed`, and its detail names each leg's recorded outcome and, when no fault is recorded, says so — no
  fault is invented or relabeled (D3). When the only legs left unattained have no verified execution, the
  requirement is `unevaluable` (D7): the evidence cannot say whether the objective was met.
  `terminalAttained` itself is the generator's verdict and is never re-derived.

## Success criterion (4A)

> A frozen, versioned interoperability profile can consume existing Phase II/III evidence and
> deterministically produce a provenance-bound qualification result of `qualified`, `not_qualified`, or
> `insufficient_evidence`, without executing new actions or altering lower-layer attribution.

## 4A scope (shipped)

- Consumes **`provider-conformance-report/2`** only (validated by contract version; other/malformed
  reports are unreadable → the required lane is absent → `insufficient_evidence`). 0.3.0 adds `/3` (D10).
- Two frozen profiles, differing **only by required lane** — the profile-relativity proof:
  - `trajectory/multi-provider-reference@1` (reference runtime lane)
  - `trajectory/multi-provider-native@1` (native `document.modelContext` browser lane)
- `qualify()` is a **pure evaluator** over supplied evidence; profiles are frozen **data**, not code.
- Requirement vocabulary (closed): `minProviders`, `terminalAttained`, `trajectoryConformance`,
  `providerGrade`, `carriedProvenance` (`validIfPresent` | `required`), `noProviderOwnedFailure`, plus a
  profile's `forbiddenFailures` attribution set.
- Evidence manifest hashes each report (SHA-256 of canonical JSON) — D6's concrete mechanism.
- **No badges.** The contract is rigorous first; badges are deferred until profile names and evidence
  semantics stabilize.

## Deferred (named now, so we don't fake it later)

- **`consumer/cross-model` profiles** need the **model id** per report. `/2` does not surface it (it
  lives in the observation, not the assembled report). When we build that profile we add `modelId` as an
  **additive** provenance field to the report (an interop-runtime minor bump) rather than inferring it
  through a side channel.
- **`trajectory/carried-state` (required) profiles** need to tell "carried nothing *by design*" from
  "carried-state *failed*." `/2` records neither the spec's `publishes`/`requiredInputs` declarations,
  so an empty `carried[]` under `carriedProvenance: required` is **`unevaluable`** today (proven by
  test) — honest, not `not_qualified`. Add the spec declarations to the evidence when that profile is
  built.

## 4B scope (shipped)

Multi-report evidence composition — combine several reports into ONE qualification without losing
provenance or merging partial truths (D8). `/1` support is deliberately NOT the headline; the
conceptual step is composition.

- **`QualificationBundle`** (or a raw report array) as input; `qualify()` composes across reports.
- **Atomic per-lane satisfaction.** Reports matching a required lane are grouped by target
  (`trajectoryId` + provider-id set); each group is evaluated wholesale (worst-of-group per requirement,
  so a failing same-target run is never cherry-picked away). A lane qualifies only if some single group
  satisfies ALL its requirements.
- **Requirement→evidence mapping.** Every `RequirementResult` carries the `reportHash` that produced its
  verdict — you can say exactly which evidence object satisfied which requirement.
- **Cross-lane compatibility.** `crossLaneCompatibility: { sameTrajectory?, sameProviders? }` gates
  composition across lanes; incompatible chosen evidence ⇒ `insufficient_evidence` (never a fused claim).
- **Bundle manifest.** Per-lane evidence refs + a `bundleHash` over the sorted contributing report
  hashes — order-independent, deterministic.
- **New profile:** `trajectory/multi-provider-dual-lane@1` — a qualifying multi-provider trajectory on
  BOTH the reference and native lanes (lane coverage; `sameTrajectory` not required). A strict
  portability profile (`sameTrajectory: true`) is deferred until the same trajectory's evidence exists on
  both lanes; its compatibility gate is proven by test today.

Proven with real fixtures: dual-lane composition QUALIFIED (each lane backed by its own report);
same-trajectory-strict composition of two DIFFERENT journeys ⇒ insufficient (no fusion); duplicate
agreeing runs ⇒ qualified deterministically; a passing + failing same-target pair ⇒ not_qualified
(no cherry-picking).

## 4C scope (shipped)

The profile-required qualification matrix — a STRUCTURING of a qualification result (no new execution).

- **Success criterion.** Given a frozen profile and a real evidence bundle spanning the required
  lanes/consumers, produce one matrix artifact showing which cells are satisfied / failed / unevaluable,
  and derive the final qualification without executing anything or changing lower-layer attribution.
- `buildQualificationMatrix(profile, bundle)` returns a requirement × required-lane grid; each cell
  carries the `reportHash` that produced its verdict, and each lane row carries its evidence lineage
  (report hashes + trajectory + providers). `renderQualificationMatrix()` prints the grid + lineage.
- **Minimum required matrix only.** The matrix fills only the profile's required dimension (the lane
  axis today), not a Cartesian product. A consumer/model axis is added when a consumer profile exists —
  which needs `modelId` in the report (the deferred additive provenance field), not a side channel.
- **Cell = evidence, not a vote (D9)** — proven: a failing required lane is `not_qualified` even when a
  sibling lane is fully green.

Proven with real fixtures (31/31 tests): dual-lane matrix QUALIFIED with distinct per-lane lineage; a
failing required lane NOT outvoted by a green lane (not_qualified); a missing lane → N/A column
(insufficient_evidence); cell lineage matches the bundle manifest.

## 0.3.0 scope

Reads `provider-conformance-report/3` from interop-runtime 0.2.0 alongside `/2` (D10,
D11). The read-model gains `legs` (both versions) and `definitions` (`/3`, when present: each provider's
`valid`, `violations`, `annotations` and `unchecked`, runtime D47). The result and the matrix gain
`refused`. Profiles and their requirement vocabulary are unchanged, and every 0.2.0 test passes
unchanged. Proven with `/3` fixtures captured from the reference runtime (no model calls): a passing
`/3` report qualifies; a refusal and a control stop are `not_qualified` on `terminalAttained` alone with
conformance, provider grade and provider ownership held; an unverified outcome is `insufficient_evidence`;
`/4` and each out-of-vocabulary value are refused with a reason.

## Phase IV status

4A (contract) · 4B (composition) · 4C (matrix) shipped and green. Publication-ready pending a final
ratification pass. Deferred profiles (consumer/cross-model, strict carried-state, same-trajectory
portability) are named with their additive-provenance prerequisites, not faked.
