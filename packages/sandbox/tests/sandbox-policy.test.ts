import type { CommandSpec, SandboxCreateRequest } from '@specproof/contracts';
import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SANDBOX_PROFILE,
  SandboxLifecycle,
  validateExecutionCommand,
  validateSandboxCreateRequest,
} from '../src/index.js';

const sourceBundle = {
  artifactId: 'source-1',
  kind: 'source' as const,
  bucket: 'specproof-artifacts',
  key: 'projects/p1/source.zip',
  sha256: 'a'.repeat(64),
  sizeBytes: 100,
  mediaType: 'application/zip',
};

const request = (): SandboxCreateRequest => ({
  runId: 'run-1',
  sourceBundle,
  executionPermissions: {
    repositoryWrite: false,
    outboundNetwork: 'none',
    maxCpu: 2,
    maxMemoryMb: 4_096,
    maxPhaseSeconds: 1_800,
  },
  limits: {
    cpu: 2,
    memoryMb: 4_096,
    phaseTimeoutSeconds: 1_800,
    normalizedLogLimitBytes: 25 * 1024 * 1024,
  },
});

describe('sandbox policy boundary', () => {
  it('locks execution to a credentialless, non-root, offline disposable profile', () => {
    expect(DEFAULT_SANDBOX_PROFILE).toMatchObject({
      user: '10001:10001',
      readOnlyRootFilesystem: true,
      assignPublicIp: false,
      taskRole: null,
      outboundNetwork: 'none',
      pidLimit: 256,
      destroyAfterTerminalState: true,
    });
    expect(validateSandboxCreateRequest(request())).toEqual(request());
  });

  it('rejects any relaxed network, write, resource, or log boundary', () => {
    expect(() =>
      validateSandboxCreateRequest({
        ...request(),
        executionPermissions: {
          ...request().executionPermissions,
          outboundNetwork: 'dependency_mirror',
        },
      }),
    ).toThrow(/outbound/i);
    expect(() =>
      validateSandboxCreateRequest({
        ...request(),
        limits: { ...request().limits, normalizedLogLimitBytes: 25 * 1024 * 1024 + 1 },
      }),
    ).toThrow(/log/i);
  });

  it('allows supported test commands but rejects secret-shaped environment keys and path escape', () => {
    const command: CommandSpec = {
      id: 'command-1',
      executable: 'python',
      args: ['-m', 'pytest', '-q'],
      workingDirectory: '.',
      environmentKeys: ['PYTHONHASHSEED'],
      timeoutSeconds: 1_800,
    };

    expect(validateExecutionCommand(command)).toEqual(command);
    expect(() =>
      validateExecutionCommand({ ...command, environmentKeys: ['GITHUB_TOKEN'] }),
    ).toThrow(/credential/i);
    expect(() => validateExecutionCommand({ ...command, workingDirectory: '../outside' })).toThrow(
      /workspace/i,
    );
  });

  it('enforces one-way cancellation and destruction', () => {
    const lifecycle = new SandboxLifecycle('sandbox-1');
    expect(lifecycle.start()).toBe('running');
    expect(lifecycle.cancel()).toBe('cancelled');
    expect(lifecycle.destroy()).toBe('destroyed');
    expect(() => lifecycle.start()).toThrow(/destroyed/i);
  });
});
