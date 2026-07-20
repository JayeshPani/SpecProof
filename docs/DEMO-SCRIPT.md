# SpecProof walkthrough — 2–3 minutes

Use a desktop viewport, hide personal browser chrome where possible, and record the public Vercel
deployment. Keep the persistent **Demo workspace — deterministic sample evidence** label visible.

## 0:00–0:18 — The problem and dashboard

**Click path:** `/` → **Start verification**

**Narration:** “A green test suite does not prove code matches the request. SpecProof guides one
developer through Project, Intent, Plan, Verify, Resolve, and Report, with one safest next action at
each checkpoint. This submission is an explicitly labeled deterministic fixture workspace.”

## 0:18–0:36 — Project

**Click path:** choose **Demonstration repository** → **Import repository** → **Continue to intent**

**Narration:** “For the hackathon, repository import is simulated from a pinned password-reset
sample. In production, GitHub or ZIP sources become immutable snapshots before analysis.”

## 0:36–0:58 — Intent decision

**Click path:** **Generate requirements** → remove the inferred requirement → **Confirm 4
requirements**

**Narration:** “SpecProof turns prose into explicit and inferred conditions, but the developer
decides scope. The confirmation action stays blocked until this inferred requirement is resolved,
and editing later would create a new version without erasing old evidence.”

## 0:58–1:12 — Plan approval

**Click path:** review the plan → **Run verification in sandbox**

**Narration:** “The plan shows relevant files, approved commands, generated checks, permissions,
and blockers before execution. This sandbox plan and approval are deterministic fixtures in the
public demo.”

## 1:12–1:38 — Partial result and evidence

**Click path:** **Leave and notify me** → observe `14/14`, `2/4`, `50%` → **Review first unmet
requirement**

**Narration:** “Existing tests pass fourteen of fourteen, yet only two of four intent checks pass,
so coverage is fifty percent. Coverage is calculated, never model-scored. The simulated evidence
shows token reuse and old-link invalidation failures with expected versus actual behavior and a
reproduction path.”

## 1:38–2:02 — Repair and diff

**Click path:** **Generate sandbox fix** → inspect the proposal and diff → **Apply in sandbox** →
**Reverify patch**

**Narration:** “Related failures are bundled into one plain-language repair. Applying this
deterministic sandbox patch requires an explicit approval; it never writes to a real repository.
SpecProof then reruns baseline and generated checks to catch regressions.”

## 2:02–2:22 — Reverification and report

**Click path:** observe `4/4`, `100%` → **View verified report**

**Narration:** “The simulated repair now satisfies four of four conditions with no regression, so
coverage reaches one hundred percent. The report preserves the pinned basis, commands, evidence,
and before-and-after result. This prototype report is deterministic and is not KMS-signed.”

## 2:22–2:45 — Simulated PR outcome

**Click path:** **Create verified pull request** → **Create verified pull request** → completed
dashboard

**Narration:** “The final pull-request result is simulated—no GitHub branch is written. The
production path will recheck drift, fully reverify, and only then publish from the verified SHA.
Back on the dashboard, SpecProof preserves original fifty-percent and current hundred-percent
coverage, making the improvement auditable.”

## 2:45–2:55 — Close

**Narration:** “SpecProof turns ‘it should work’ into a guided, reproducible proof—while keeping
uncertainty, approvals, and production boundaries visible.”
