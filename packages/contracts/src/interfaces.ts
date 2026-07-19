import type { ZodType } from 'zod';

import type { SourceKind, WorkflowStatus } from './enums.js';
import type { MutationRequestEnvelope } from './mutations.js';
import type { BranchDriftState, PublicationRequest } from './publication.js';
import type {
  ArtifactReference,
  CommandSpec,
  DependencyPreparationPermissions,
  ExecutionPermissions,
  GeneratedTest,
  GitCommitSha,
  IsoTimestamp,
  Report,
  RequirementResult,
  Sha256,
  SourceSnapshot,
} from './schemas.js';

export interface SourceAuthorizationRequest extends MutationRequestEnvelope {
  readonly callbackUrl: string;
}

export interface SourceAuthorization {
  readonly authorizationId: string;
  readonly kind: 'github';
  readonly accountLogin: string;
  readonly expiresAt: IsoTimestamp | null;
}

export interface SourceUploadRequest extends MutationRequestEnvelope {
  readonly fileName: string;
  readonly upload: ArtifactReference;
}

export interface SourceUploadReceipt {
  readonly uploadId: string;
  readonly digest: Sha256;
  readonly acceptedAt: IsoTimestamp;
}

export interface RepositorySummary {
  readonly id: string;
  readonly fullName: string;
  readonly defaultBranch: string;
  readonly private: boolean;
}

export interface BranchSummary {
  readonly name: string;
  readonly headSha: GitCommitSha;
}

export type SourceSelection =
  | {
      readonly kind: 'github';
      readonly authorizationId: string;
      readonly repository: string;
      readonly branch: string;
    }
  | { readonly kind: 'zip'; readonly uploadId: string }
  | { readonly kind: 'demo'; readonly demoId: string };

export interface SourceImportRequest extends MutationRequestEnvelope {
  readonly selection: SourceSelection;
}

export interface SourceImportReceipt {
  readonly importId: string;
  readonly status: WorkflowStatus;
  readonly acceptedAt: IsoTimestamp;
}

export interface PinSourceSnapshotRequest extends MutationRequestEnvelope {
  readonly importId: string;
}

export interface RevokeSourceAuthorizationRequest extends MutationRequestEnvelope {
  readonly authorizationId: string;
}

/** Credentials remain inside the provider implementation and are never returned. */
export interface SourceProvider {
  readonly kind: SourceKind;
  authorize(request: SourceAuthorizationRequest): Promise<SourceAuthorization>;
  upload(request: SourceUploadRequest): Promise<SourceUploadReceipt>;
  listRepositories(authorizationId: string): Promise<readonly RepositorySummary[]>;
  listBranches(authorizationId: string, repository: string): Promise<readonly BranchSummary[]>;
  importSource(request: SourceImportRequest): Promise<SourceImportReceipt>;
  pinSnapshot(request: PinSourceSnapshotRequest): Promise<SourceSnapshot>;
  revoke(request: RevokeSourceAuthorizationRequest): Promise<void>;
}

export interface TestAdapterDetection {
  readonly supported: boolean;
  readonly runtime: 'python' | 'node' | null;
  readonly packageManager: 'pip' | 'uv' | 'poetry' | 'npm' | 'pnpm' | 'yarn' | null;
  readonly framework: 'pytest' | 'jest' | 'vitest' | 'node_test' | null;
  readonly blockers: readonly string[];
}

export interface OfflineDependencyRequest {
  readonly sourceSnapshot: SourceSnapshot;
  readonly lockfileHash: Sha256;
  readonly permissions: DependencyPreparationPermissions;
}

export interface GeneratedTestPlacementRequest {
  readonly sandboxId: string;
  readonly tests: readonly GeneratedTest[];
}

export interface TestResultParseRequest {
  readonly command: CommandSpec;
  readonly exitCode: number;
  readonly normalizedLog: ArtifactReference;
}

export interface TestExecutionResult {
  readonly passed: number;
  readonly failed: number;
  readonly skipped: number;
  readonly requirementResults: readonly RequirementResult[];
}

export interface TestAdapter {
  readonly id: string;
  detectSupport(snapshot: SourceSnapshot): Promise<TestAdapterDetection>;
  prepareOfflineDependencies(request: OfflineDependencyRequest): Promise<ArtifactReference>;
  determineBaselineCommand(snapshot: SourceSnapshot): Promise<CommandSpec>;
  placeGeneratedTests(request: GeneratedTestPlacementRequest): Promise<void>;
  parseResults(request: TestResultParseRequest): Promise<TestExecutionResult>;
}

export interface SandboxLimits {
  readonly cpu: number;
  readonly memoryMb: number;
  readonly phaseTimeoutSeconds: number;
  readonly normalizedLogLimitBytes: number;
}

export interface SandboxCreateRequest {
  readonly runId: string;
  readonly sourceBundle: ArtifactReference;
  readonly dependencyBundle?: ArtifactReference;
  readonly executionPermissions: ExecutionPermissions;
  readonly limits: SandboxLimits;
}

export interface SandboxHandle {
  readonly id: string;
  readonly runId: string;
  readonly createdAt: IsoTimestamp;
  readonly expiresAt: IsoTimestamp;
}

export interface SandboxExecutionResult {
  readonly exitCode: number;
  readonly normalizedLog: ArtifactReference;
  readonly startedAt: IsoTimestamp;
  readonly completedAt: IsoTimestamp;
}

export interface SandboxPatchResult {
  readonly patchHash: Sha256;
  readonly patch: ArtifactReference;
  readonly affectedFiles: readonly string[];
}

export interface SandboxProvider {
  create(request: SandboxCreateRequest): Promise<SandboxHandle>;
  execute(handle: SandboxHandle, command: CommandSpec): Promise<SandboxExecutionResult>;
  readFile(handle: SandboxHandle, path: string): Promise<Uint8Array>;
  writeFile(handle: SandboxHandle, path: string, contents: Uint8Array): Promise<void>;
  applyPatch(handle: SandboxHandle, patch: ArtifactReference): Promise<SandboxPatchResult>;
  snapshot(handle: SandboxHandle): Promise<ArtifactReference>;
  cancel(handle: SandboxHandle): Promise<void>;
  destroy(handle: SandboxHandle): Promise<void>;
}

export interface AgentStageInput {
  readonly runId: string;
  readonly immutableArtifacts: readonly ArtifactReference[];
  readonly model: string;
  readonly modelVersion: string;
  readonly promptVersion: string;
  readonly correlationId: string;
}

/** Agent stages propose schema-validated artifacts and have no side-effect credentials. */
export interface AgentStage<TInput extends AgentStageInput, TOutput> {
  readonly id: string;
  readonly outputSchema: ZodType<TOutput>;
  propose(input: Readonly<TInput>): Promise<TOutput>;
}

export type BranchDriftResult = BranchDriftState;

export interface PublishedBranch {
  readonly repository: string;
  readonly branch: string;
  readonly baseSha: GitCommitSha;
}

export interface PullRequestReference {
  readonly number: number;
  readonly url: string;
}

export interface Publisher {
  recheckDrift(request: PublicationRequest): Promise<BranchDriftResult>;
  createBranch(request: PublicationRequest): Promise<PublishedBranch>;
  push(branch: PublishedBranch, patch: ArtifactReference): Promise<GitCommitSha>;
  openPullRequest(
    request: PublicationRequest,
    branch: PublishedBranch,
    verifiedCommitSha: GitCommitSha,
  ): Promise<PullRequestReference>;
  attachReport(pullRequest: PullRequestReference, report: Report): Promise<void>;
}
