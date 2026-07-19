# Architecture

## Durable control flow

AWS Step Functions Standard is the sole workflow orchestrator. Each bounded state invokes deterministic control-plane code or an ephemeral ECS task. PostgreSQL stores durable product state and append-only run-event metadata; S3 stores encrypted source bundles, logs, generated tests, patches, and reports. The web BFF exposes resumable SSE from monotonic run events, with polling as fallback.

```text
Next.js BFF
  ├─ PostgreSQL / Prisma — drafts, versions, runs, outcomes, approvals, events
  ├─ S3 — large immutable artifacts
  └─ Step Functions Standard
       ├─ import and map source
       ├─ prepare lockfile dependencies through controlled mirrors
       ├─ execute baseline and generated tests offline
       ├─ adjudicate deterministic evidence
       ├─ generate/apply a sandbox overlay patch
       ├─ fully reverify
       └─ render immutable report / request separately confirmed publication
```

Agent stages accept immutable references and return Zod-validated proposed artifacts. They never receive infrastructure or publication credentials. Side effects remain in deterministic source, sandbox, report, and publisher adapters.

## Trust boundaries

1. Browser input is untrusted and enters authenticated, authorized BFF mutations carrying idempotency and expected-version checks.
2. Repository content is untrusted and prompt-injection-capable. It is inspected as data and never grants agent authority.
3. Dependency preparation may use controlled mirrors. Test execution uses a distinct permission type with outbound network fixed to none.
4. Runners are non-root, credentialless, private, resource-bounded, and destroyed after completion/cancellation.
5. GitHub publication happens only from the control plane after verified-report, approval, current-base, drift, and idempotency guards pass.

## Versioning

Source snapshots, intent contracts, plans, generated-test sets, runs, fixes, reports, and publications form immutable predecessor chains. Editing completed Project, Intent, or Plan creates a new version and preserves prior evidence. Verified reports bind the exact requirement result set, commands, hashes, runner image, tools, models, prompt versions, and before/after SHAs.
