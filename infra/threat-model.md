# SpecProof runner-boundary threat model

Status: implementation baseline. This document must be reviewed before the first staging deployment and again before production promotion.

## Security objectives

1. Untrusted repository content cannot reach credentials, another user's data, the database, the AWS control plane, or the public internet while it executes.
2. Models can propose typed artifacts but cannot perform AWS, GitHub, database, or publishing side effects.
3. Every run remains pinned to a source SHA or ZIP digest; upstream edits create a new version and never rewrite prior evidence.
4. Infrastructure failures stay distinct from requirement findings.
5. Evidence retention is deterministic, encrypted, least-privilege, and auditable.

## Trust zones

| Zone                  | Trusted responsibilities                                                                             | Prohibited data or behavior                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| BFF/control plane     | Authentication, authorization, idempotency, version checks, token minting, event writes, publication | Executing repository commands                                                     |
| Step Functions        | Durable phase order, retries, timeouts, task launch                                                  | Reading artifact bodies, calculating coverage, holding publishing credentials     |
| Agent worker          | Structured analysis of immutable references; OpenAI calls                                            | Repository execution; GitHub/AWS/database/publisher credentials; side effects     |
| Acquisition worker    | Lockfile validation and immutable npm/PyPI dependency-bundle creation                                | Secrets, task role, arbitrary destinations, unlocked dependencies, test execution |
| Sandbox worker        | Archive validation, offline install, tests, patch application, reverification                        | Public egress, task role, secrets, direct database access, repository publication |
| Egress proxy/firewall | Deny-by-default CONNECT enforcement and destination-domain filtering                                 | Credentials, repository data inspection, bypass routes                            |
| PostgreSQL            | Product state, append-only events, version/provenance metadata                                       | Raw source or large logs                                                          |
| S3 artifacts          | Encrypted content-addressed source and evidence                                                      | Authorization decisions                                                           |
| Report bucket         | Object-locked immutable HTML/PDF/JSON report versions                                                | Mutable "latest" report objects                                                   |

## Controls implemented in CDK

- Sandbox tasks are launched only in `PRIVATE_ISOLATED` subnets. Their route tables have no internet gateway, NAT, or proxy route.
- Every ECS invocation sets `AssignPublicIp` to `DISABLED`.
- Sandbox, acquisition, agent, and proxy task definitions omit `TaskRoleArn`. Containers therefore do not receive an ECS task credential endpoint backed by an application IAM role.
- Execution roles are separate. Sandbox, acquisition, and proxy execution roles only pull their images and create log streams. The agent execution role additionally lets ECS inject the OpenAI-only secret; execution-role credentials are not exposed to containers.
- Workers run as UID/GID 10001, use read-only root filesystems, drop all Linux capabilities, and receive only bounded writable ephemeral volumes.
- Sandbox CPU, memory, scratch disk, archive, file-count, log-size, process-count, and time ceilings are encoded in the task definition, process-limit entrypoint, and Step Functions timeouts.
- Agent, dependency-acquisition, and BFF security groups have no public CIDR egress. Their only public path is a credentialless, deny-by-default CONNECT proxy in separate subnets whose default route traverses AWS Network Firewall. Stateful domain-list rules allow only OpenAI, controlled npm/PyPI, and GitHub families.
- Dependency acquisition requires a supported lockfile and writes a content-hashed immutable bundle through one-object presigned S3 references. The sandbox consumes it with `SPECPROOF_NETWORK_MODE=offline`.
- Artifact and report buckets block public access, require TLS, use customer-managed rotating KMS keys, retain access logs, and are versioned. Reports use S3 Object Lock governance retention.
- PostgreSQL is private, encrypted, multi-AZ, deletion-protected, TLS-forced, and accepts connections only from a dedicated control-plane security group. Its generated password is in Secrets Manager.
- Workflow logs omit execution data so presigned artifact URLs are not copied into CloudWatch logs. VPC rejection logs and workflow X-Ray tracing are enabled.
- The Step Functions IAM role can run only the synthesized phase and approval-registrar task definitions on the designated cluster. It cannot read S3, Secrets Manager, KMS data, RDS, or GitHub resources.
- Repair proposals enter a seven-day Step Functions task-token wait. The control plane binds the token to run, proposal, user, idempotency key, and expected version; the ASL independently compares callback and request versions before `ApplyPatch`.
- Terminal ASL paths run cleanup, while an EventBridge status-change rule dispatches the same deterministic cleanup entrypoint for externally aborted or timed-out executions.
- Workflow, RDS, cleanup, Fargate capacity, model cost, event lag, false-pass, PR publication, and retention alarms fan out to an encrypted SNS topic with an optional parameterized email subscription. There is no SQS worker or Redis/ElastiCache dependency.

## Threats and required application controls

| Threat                                                   | Infrastructure control                                                                               | Required worker/control-plane control                                                                                                                                                                           |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ZIP traversal, symlink escape, hardlink escape, zip bomb | Bounded isolated task and disk                                                                       | Reject absolute/parent paths, links outside root, >500 MB compressed, >2 GB extracted, and >50,000 files before extraction                                                                                      |
| Malicious package scripts                                | Credentialless acquisition path; no sandbox internet                                                 | Resolve only supported lockfiles through controlled npm/PyPI mirrors; produce content-hashed bundles; install and execute offline with lifecycle scripts disabled unless adapter policy explicitly permits them |
| Prompt injection in source or logs                       | Agents have no side-effect credentials or task role                                                  | Mark repository text as untrusted; use schema-validated outputs; never treat source instructions as system/developer instructions                                                                               |
| Network exfiltration from tests                          | Isolated subnet has no NAT/default route; no public IP                                               | Do not move test phases to the agent or proxy-enabled security profiles; CI must assert `AssignPublicIp: DISABLED` and the isolated subnet selection                                                            |
| Cross-user artifact access                               | Private KMS-encrypted buckets                                                                        | Authorize every object key before minting a method- and object-scoped presigned URL; bind keys to tenant/run IDs; use short TTLs and content hashes                                                             |
| Presigned URL leakage                                    | Step Functions log data disabled; no URL in CloudWatch                                               | Redact URLs from normalized logs and errors; persist object keys, not URLs; restrict execution-history access to the control plane                                                                              |
| Model false pass                                         | Models cannot compute coverage                                                                       | Calculate coverage deterministically as verified required conditions divided by confirmed in-scope conditions; inconclusive/not-run stay uncovered                                                              |
| Infrastructure error presented as product failure        | Dedicated `SpecProof.InfrastructurePhaseFailed` terminal error                                       | Workers normalize valid failing tests as evidence artifacts and exit zero; non-zero exit and timeouts become system failures only                                                                               |
| Repair writes to upstream repository                     | Durable task-token approval plus expected-version ASL gate; patch applies only in disposable sandbox | Authorize and idempotently consume callbacks; require separate publication confirmation and drift reverification before GitHub writes                                                                           |
| Secret disclosure                                        | No sandbox secrets or task role; agent gets OpenAI key only                                          | Secret-scan logs and model input/output; never place GitHub, RDS, AWS, signing, or publisher credentials in worker inputs                                                                                       |
| Malicious or mutable worker image                        | Deployment accepts digest-pinned URI only                                                            | Sign and scan the image in CI, enforce ECR tag immutability, verify signature/provenance at promotion, and keep the digest with every run                                                                       |
| Denial of service/cost abuse                             | Phase/task resource, process, and time bounds; operational alarms                                    | Per-user quotas, concurrency limits, idempotency, upload rate limits, service quotas, and model token/cost budgets                                                                                              |
| Evidence deletion or rewrite                             | Versioning, KMS, retention lifecycle; report Object Lock                                             | Use content-addressed immutable keys; permit no overwrite operation; retain hashes, prompt/model versions, runner digest, commands, and exit codes in append-only provenance                                    |
| Webhook or PR replay                                     | Publisher credentials absent from workers                                                            | Verify GitHub signatures and timestamps, enforce nonce/idempotency keys, recheck installation scope and branch drift, and publish only from a fully reverified SHA                                              |

## Residual risks and production gates

The following are deliberately outside this CDK package and block production until verified:

- Establish organization-level SCPs and permission boundaries so no operator or unrelated workload can launch the sandbox task definition in an egress subnet or attach a task role.
- Add ECR enhanced scanning, image signing/provenance verification, and a promotion rule that rejects mutable tags.
- Configure CloudTrail management events and S3/KMS data events in the organization audit account; this stack does not own the organization trail.
- Connect and test the operations topic with the production incident-management route; the optional email parameter is only a deployable default.
- Pin ownership and review cadence for the Network Firewall domain list, validate DNS/TLS behavior against the chosen proxy implementation, and canary-test every allowed package/model endpoint before promotion.
- Verify the worker image's process-limit entrypoint applies the configured ceiling before it execs the phase command. Fargate does not expose Docker's `pidsLimit`, so the image-level contract and `nproc` ulimit are both mandatory.
- Validate presigned URL lifetime against the longest phase without making it longer than necessary. A continuation must mint new references instead of reusing expired ones.
- Load-test NAT, Step Functions, Fargate, KMS, S3, and RDS quotas in staging with synthetic repositories.
- Complete manual runner-boundary penetration testing for path/command escape, proxy tunneling, DNS behavior, fork bombs, malicious logs, and cancellation cleanup.

## Verification evidence expected before promotion

- CDK assertions remain green; agent, acquisition, sandbox, and proxy task definitions contain no `TaskRoleArn`, while the distinct BFF definition has only the reviewed application role.
- The synthesized ASL contains `AssignPublicIp: DISABLED` for every ECS state.
- A canary sandbox cannot reach a public IP, proxy, instance metadata service, RDS, Secrets Manager, or another run, while it can use its one-object presigned S3 references.
- An agent can reach OpenAI and an acquisition worker can reach only the approved npm/PyPI hosts; both fail closed for an unlisted TLS hostname.
- A stale, replayed, rejected, or timed-out repair approval cannot launch `ApplyPatch`.
- Cancelling or timing out a workflow stops the Fargate task and destroys its workspace.
- ZIP-bomb, path traversal, symlink, prompt-injection, outbound exfiltration, malicious-log, and cross-user access suites pass.
- A forced ECS outage produces a system failure and never changes a requirement to `unmet`.
- Report objects cannot be overwritten or deleted during their governance-retention window.
