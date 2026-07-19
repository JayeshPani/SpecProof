# SpecProof infrastructure

This package defines the production AWS boundary for SpecProof. It is intentionally a deployment scaffold: it can be synthesized and reviewed, but this repository does not deploy it automatically.

## What it creates

- A two-AZ VPC with separate firewall, filtered-proxy, worker, and sandbox subnet groups. Agent, acquisition, control-plane, and sandbox tasks have no default internet route and never receive public IPs.
- AWS Network Firewall plus a credentialless CONNECT proxy. The proxy is the only application security group allowed to originate public TLS and the firewall permits only OpenAI, npm/PyPI, and GitHub domain families.
- Five digest-pinned Fargate task definitions:
  - `specproof-control-plane` runs the Next.js BFF behind an HTTPS ALB and owns the narrowly scoped RDS, workflow, S3, and callback permissions;
  - `specproof-agent` receives only the OpenAI API key, has no task role, and can use only the filtered proxy and AWS private endpoints;
  - `specproof-dependency-acquisition` has no task role or secret and downloads only lockfile-selected dependencies from allowed npm/PyPI mirrors;
  - `specproof-sandbox` has no task role, secret, public route, or proxy access and executes against an immutable dependency bundle offline;
  - `specproof-egress-proxy` is deny-by-default, credentialless, and routed through Network Firewall.
- A Standard Step Functions state machine as the only durable job orchestrator. There is no Redis, ElastiCache, SQS worker, or second workflow engine.
- PostgreSQL on encrypted, private, multi-AZ RDS with automated backups, Performance Insights, forced TLS, deletion protection, and a generated Secrets Manager credential.
- KMS-encrypted S3 storage for source, logs, dependency bundles, generated tests, and patches, plus a separate object-locked report bucket.
- KMS-encrypted CloudWatch logs, VPC rejection flow logs, workflow tracing, alarms, and an encrypted SNS operations topic.

```mermaid
flowchart LR
  ALB["HTTPS ALB"] --> BFF["Next.js BFF / control plane"]
  BFF --> SFN["Step Functions Standard"]
  SFN --> AG["Agent Fargate tasks\nisolated, no public IP"]
  SFN --> ACQ["Dependency acquisition\nisolated, no credentials"]
  SFN --> SB["Sandbox Fargate tasks\nisolated, no public IP"]
  AG --> PX["Deny-by-default proxy"]
  ACQ --> PX
  BFF --> PX
  PX --> NFW["AWS Network Firewall\ndomain allow-list"]
  NFW --> OA["OpenAI / npm / PyPI / GitHub"]
  AG --> S3["Presigned S3 references"]
  ACQ --> S3
  SB --> S3
  BFF --> PG["Private RDS PostgreSQL"]
  S3 --> REP["Object-locked reports"]
```

## Durable workflow

The state machine is manager-controlled and phase-bounded:

`Import → Intent agent → Repository map → dependency acquisition → offline preparation → Plan agent → Baseline tests → Test-generation agent → Generated tests → Evidence agent → repair proposal → durable approval → Patch application → Reverify → Report → cleanup`

Repository work, dependency acquisition, and model work use different task definitions and security groups. Tests, patch application, import expansion, and offline preparation always use the isolated sandbox profile. Acquisition accepts a supported lockfile, fetches through the filtered proxy, and writes a content-hashed immutable bundle through a one-object presigned S3 URL. The sandbox then installs and runs offline. Agent tasks never execute repository commands.

An ordinary verification execution defaults to `request.entry = "verify"`. Both the verify and repair routes stop at a Step Functions task-token callback after `ProposeRepair`. The BFF persists the token against the run, requires an idempotent authorized decision with the expected proposal version, and calls `SendTaskSuccess`; stale, rejected, or timed-out approvals cannot reach `ApplyPatch`. `request.entry = "report"` creates a partial or verified report from already pinned evidence.

Normal terminal paths run an explicit cleanup phase. An EventBridge rule also launches the deterministic BFF cleanup entrypoint for externally `ABORTED` or `TIMED_OUT` executions, covering `StopExecution` paths that bypass ASL catches. This is cleanup dispatch only; Step Functions Standard remains the sole durable workflow orchestrator.

All application-level test outcomes must be normalized into signed output artifacts and returned with exit code zero. A non-zero worker exit, ECS failure, or phase timeout is an infrastructure failure and reaches `SpecProof.InfrastructurePhaseFailed`; it must never be mapped to an unmet requirement.

## Execution input contract

Step Functions carries references, not source, logs, patches, model transcripts, or test payloads. The BFF creates narrowly scoped presigned HTTPS references before starting an execution:

```json
{
  "runId": "run_01J...",
  "request": {
    "entry": "verify",
    "fix": { "expectedVersion": 7 }
  },
  "phaseRefs": {
    "import_source": {
      "inputRef": "https://signed-source-reference",
      "outputRef": "https://signed-import-result-reference"
    },
    "analyze_intent": {
      "inputRef": "https://signed-intent-input-reference",
      "outputRef": "https://signed-contract-output-reference"
    },
    "generate_report": {
      "inputRef": "https://signed-evidence-reference",
      "outputRef": "https://signed-report-output-reference"
    }
  }
}
```

Every route requires all phase keys it can traverse:

- verify: `import_source`, `analyze_intent`, `map_repository`, `acquire_dependencies`, `prepare_offline_dependencies`, `build_plan`, `baseline_tests`, `generate_tests`, `generated_tests`, `evaluate_evidence`, `propose_repair` when needed, `generate_report`, and `cleanup_success`/`cleanup_failure`;
- repair: `propose_repair`, `apply_patch`, `reverify`, `evaluate_reverification`, `generate_report`, and both cleanup references;
- report: `generate_report` and both cleanup references.

References should be single-object, single-method, content-hash-bound URLs with the shortest TTL that covers the bounded phase. The BFF persists immutable S3 object keys and hashes in PostgreSQL; it does not persist a presigned URL as product state.

## Retention and limits

| Data                                    | Storage                     | Infrastructure retention |
| --------------------------------------- | --------------------------- | ------------------------ |
| Source snapshots and complete logs      | artifact bucket             | 7 days                   |
| Dependency cache keyed by lockfile hash | artifact bucket             | 30 days                  |
| Generated tests and patches             | artifact bucket             | 90 days                  |
| HTML, PDF, and signed JSON reports      | object-locked report bucket | 90 days                  |
| PostgreSQL backups                      | RDS                         | 14 days                  |
| Runner operational logs                 | CloudWatch                  | 7 days                   |

The sandbox receives hard application limits as environment configuration: 500 MB compressed input, 2 GB extracted workspace, 50,000 files, 25 MB normalized logs, 2 vCPU, 4 GB RAM, and a 30-minute phase ceiling. Every runner and proxy task uses a process-limiting entrypoint and an ECS `nproc` ulimit; the entrypoint must apply the same ceiling before launching the requested worker. Step Functions also enforces per-state timeouts, so a compromised worker cannot extend its own deadline.

The encrypted operations topic receives workflow, RDS, cleanup, Fargate-capacity, model-cost, event-lag, false-pass, PR-publication, and retention-deletion alarms. `OperationsNotificationEmail` conditionally creates an email subscription; production should normally route the topic to the organization on-call integration.

## Parameters

| CloudFormation parameter      | Meaning                                                                                                                     |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `WorkerImageUri`              | Digest-pinned ECR image containing the bounded agent, dependency-acquisition, sandbox, and process-limit entrypoints.       |
| `ControlPlaneImageUri`        | Digest-pinned ECR image containing the Next.js BFF, health check, approval registrar, and cancellation-cleanup entrypoints. |
| `EgressProxyImageUri`         | Digest-pinned ECR image containing the deny-by-default CONNECT proxy and health check.                                      |
| `OpenAiApiKeySecretArn`       | Existing Secrets Manager secret containing only the OpenAI API key.                                                         |
| `GitHubAppSecretArn`          | Existing JSON secret containing only GitHub OAuth/App control-plane credentials.                                            |
| `CertificateArn`              | ACM certificate for the public HTTPS ALB listener.                                                                          |
| `S3PrefixListId`              | Regional AWS-managed S3 prefix-list ID used instead of worker `0.0.0.0/0` rules.                                            |
| `OperationsNotificationEmail` | Optional on-call email subscription; empty means topic only.                                                                |
| `DailyModelCostAlarmUsd`      | Configurable daily `ModelCostUsd` alarm threshold.                                                                          |

GitHub installation tokens are minted only by the control plane. GitHub, database, signing, publication, and AWS application credentials are never injected into the agent, acquisition, sandbox, or proxy definitions.

## Local checks

From the repository root:

```bash
pnpm install
pnpm --filter @specproof/infra typecheck
pnpm --filter @specproof/infra test
pnpm --filter @specproof/infra synth
```

Synthesis does not contact AWS. Deployment requires an explicit environment-specific review of image provenance, both secret KMS policies, ACM/DNS, firewall allow-list ownership, S3 prefix-list selection, database sizing, alarm subscriptions, service quotas, and the controls in [threat-model.md](./threat-model.md).
