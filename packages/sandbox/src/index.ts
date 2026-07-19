import {
  ArtifactReferenceSchema,
  CommandSpecSchema,
  ExecutionPermissionsSchema,
  type CommandSpec,
  type SandboxCreateRequest,
} from '@specproof/contracts';
import { z } from 'zod';

export const DEFAULT_SANDBOX_PROFILE = Object.freeze({
  user: '10001:10001',
  readOnlyRootFilesystem: true,
  assignPublicIp: false,
  taskRole: null,
  outboundNetwork: 'none' as const,
  pidLimit: 256,
  destroyAfterTerminalState: true,
  writableWorkspaceOnly: true,
});

const SandboxLimitsSchema = z
  .object({
    cpu: z.number().positive().max(2),
    memoryMb: z.number().int().positive().max(4_096),
    phaseTimeoutSeconds: z.number().int().positive().max(1_800),
    normalizedLogLimitBytes: z
      .number()
      .int()
      .positive()
      .max(25 * 1024 * 1024),
  })
  .strict();

const SandboxCreateRequestSchema = z
  .object({
    runId: z.string().trim().min(1).max(200),
    sourceBundle: ArtifactReferenceSchema,
    dependencyBundle: ArtifactReferenceSchema.optional(),
    executionPermissions: ExecutionPermissionsSchema,
    limits: SandboxLimitsSchema,
  })
  .strict()
  .superRefine((request, context) => {
    if (request.sourceBundle.kind !== 'source') {
      context.addIssue({
        code: 'custom',
        path: ['sourceBundle', 'kind'],
        message: 'The sandbox source bundle must be a source artifact',
      });
    }
    if (request.dependencyBundle && request.dependencyBundle.kind !== 'dependency_bundle') {
      context.addIssue({
        code: 'custom',
        path: ['dependencyBundle', 'kind'],
        message: 'Offline dependencies must use a dependency_bundle artifact',
      });
    }
    if (
      request.limits.cpu > request.executionPermissions.maxCpu ||
      request.limits.memoryMb > request.executionPermissions.maxMemoryMb ||
      request.limits.phaseTimeoutSeconds > request.executionPermissions.maxPhaseSeconds
    ) {
      context.addIssue({
        code: 'custom',
        path: ['limits'],
        message: 'Sandbox limits cannot exceed the explicitly approved execution permissions',
      });
    }
  });

export function validateSandboxCreateRequest(value: unknown): SandboxCreateRequest {
  const parsed = SandboxCreateRequestSchema.parse(value);
  return {
    runId: parsed.runId,
    sourceBundle: parsed.sourceBundle,
    executionPermissions: parsed.executionPermissions,
    limits: parsed.limits,
    ...(parsed.dependencyBundle ? { dependencyBundle: parsed.dependencyBundle } : {}),
  };
}

const permittedExecutables = new Set([
  'node',
  'npm',
  'pnpm',
  'poetry',
  'python',
  'python3',
  'uv',
  'yarn',
]);
const credentialKey = /(aws|credential|github|private|secret|token|password|api_?key)/i;

function isWorkspaceRelative(path: string): boolean {
  if (/^(?:\/|\\|[a-zA-Z]:[\\/])/.test(path)) return false;
  return !path.split(/[\\/]+/).includes('..');
}

export function validateExecutionCommand(value: unknown): CommandSpec {
  const command = CommandSpecSchema.parse(value);
  if (!permittedExecutables.has(command.executable)) {
    throw new Error(`Executable ${command.executable} is not permitted by the v1 test policy`);
  }
  if (!isWorkspaceRelative(command.workingDirectory)) {
    throw new Error('Command workingDirectory must stay inside the disposable workspace');
  }
  if (command.environmentKeys.some((key) => credentialKey.test(key))) {
    throw new Error('Credential-shaped environment keys cannot enter the sandbox');
  }
  return command;
}

export type SandboxLifecycleState = 'created' | 'running' | 'cancelled' | 'destroyed';

export class SandboxLifecycle {
  readonly sandboxId: string;
  #state: SandboxLifecycleState = 'created';

  constructor(sandboxId: string) {
    if (!sandboxId.trim()) throw new Error('sandboxId is required');
    this.sandboxId = sandboxId;
  }

  get state(): SandboxLifecycleState {
    return this.#state;
  }

  start(): SandboxLifecycleState {
    if (this.#state !== 'created') {
      throw new Error(`A ${this.#state} sandbox cannot be started`);
    }
    this.#state = 'running';
    return this.#state;
  }

  cancel(): SandboxLifecycleState {
    if (this.#state === 'destroyed') throw new Error('A destroyed sandbox cannot be cancelled');
    this.#state = 'cancelled';
    return this.#state;
  }

  destroy(): SandboxLifecycleState {
    this.#state = 'destroyed';
    return this.#state;
  }
}
