import type { CommandSpec, TestAdapterDetection } from '@specproof/contracts';

export interface RepositoryManifest {
  readonly files: readonly string[];
  readonly pythonVersion?: string;
  readonly nodeVersion?: string;
  readonly pyproject?: string;
  readonly packageJson?: {
    readonly packageManager?: string;
    readonly scripts?: Readonly<Record<string, string>>;
    readonly dependencies?: Readonly<Record<string, string>>;
    readonly devDependencies?: Readonly<Record<string, string>>;
  };
}

const includesFile = (files: readonly string[], name: string) =>
  files.some((file) => file.toLowerCase() === name.toLowerCase());

function majorMinor(version: string | undefined): readonly [number, number] | null {
  const match = version?.match(/^(\d+)\.(\d+)/);
  return match ? [Number(match[1]), Number(match[2])] : null;
}

function pythonManager(files: readonly string[]): TestAdapterDetection['packageManager'] {
  if (includesFile(files, 'uv.lock')) return 'uv';
  if (includesFile(files, 'poetry.lock')) return 'poetry';
  if (
    includesFile(files, 'requirements.txt') ||
    includesFile(files, 'requirements.lock') ||
    includesFile(files, 'Pipfile.lock')
  ) {
    return 'pip';
  }
  return null;
}

function nodeManager(manifest: RepositoryManifest): TestAdapterDetection['packageManager'] {
  const declared = manifest.packageJson?.packageManager?.split('@')[0];
  if (declared === 'npm' || declared === 'pnpm' || declared === 'yarn') return declared;
  if (includesFile(manifest.files, 'pnpm-lock.yaml')) return 'pnpm';
  if (includesFile(manifest.files, 'yarn.lock')) return 'yarn';
  if (
    includesFile(manifest.files, 'package-lock.json') ||
    includesFile(manifest.files, 'npm-shrinkwrap.json')
  ) {
    return 'npm';
  }
  return null;
}

function nodeFramework(manifest: RepositoryManifest): TestAdapterDetection['framework'] {
  const packages = {
    ...manifest.packageJson?.dependencies,
    ...manifest.packageJson?.devDependencies,
  };
  const testScript = manifest.packageJson?.scripts?.test ?? '';
  if ('vitest' in packages || /\bvitest\b/.test(testScript)) return 'vitest';
  if ('jest' in packages || /\bjest\b/.test(testScript)) return 'jest';
  if (/\bnode\s+--test\b/.test(testScript)) return 'node_test';
  return null;
}

export function detectTestStack(manifest: RepositoryManifest): TestAdapterDetection {
  const files = manifest.files;
  const blockers: string[] = [];
  const isPython =
    includesFile(files, 'pyproject.toml') || files.some((file) => file.endsWith('.py'));
  const isNode = includesFile(files, 'package.json');

  if (files.some((file) => /(^|\/)Dockerfile$/i.test(file))) blockers.push('custom_dockerfile');
  if (files.some((file) => /(^|\/)docker-compose(?:\.[^.]+)?\.ya?ml$/i.test(file))) {
    blockers.push('external_services');
  }
  if (isPython && isNode) blockers.push('multiple_runtimes');

  if (isPython && !isNode) {
    const version = majorMinor(manifest.pythonVersion);
    const packageManager = pythonManager(files);
    if (!packageManager) blockers.push('unlocked_dependencies');
    if (!version || version[0] !== 3 || version[1] < 11 || version[1] > 13) {
      blockers.push('unsupported_python_version');
    }
    const framework =
      /pytest/i.test(manifest.pyproject ?? '') ||
      files.some((file) => /(^|\/)test[s_\/].*\.py$/i.test(file))
        ? 'pytest'
        : null;
    if (!framework) blockers.push('unsupported_test_framework');
    return {
      supported: blockers.length === 0,
      runtime: 'python',
      packageManager,
      framework,
      blockers,
    };
  }

  if (isNode) {
    const version = majorMinor(manifest.nodeVersion);
    const packageManager = nodeManager(manifest);
    const framework = nodeFramework(manifest);
    if (!packageManager) blockers.push('unlocked_dependencies');
    if (!version || (version[0] !== 22 && version[0] !== 24)) {
      blockers.push('unsupported_node_version');
    }
    if (!framework) blockers.push('unsupported_test_framework');
    return {
      supported: blockers.length === 0,
      runtime: 'node',
      packageManager,
      framework,
      blockers,
    };
  }

  blockers.push('unsupported_runtime');
  return {
    supported: false,
    runtime: null,
    packageManager: null,
    framework: null,
    blockers,
  };
}

export function determineBaselineCommand(detection: TestAdapterDetection): CommandSpec {
  if (!detection.supported || !detection.runtime || !detection.framework) {
    throw new Error(`Cannot create a baseline command: ${detection.blockers.join(', ')}`);
  }

  if (detection.runtime === 'python') {
    return {
      id: 'baseline-pytest',
      executable: 'python',
      args: ['-m', 'pytest', '-q'],
      workingDirectory: '.',
      environmentKeys: ['PYTHONHASHSEED'],
      timeoutSeconds: 1_800,
    };
  }

  if (detection.framework === 'node_test') {
    return {
      id: 'baseline-node-test',
      executable: 'node',
      args: ['--test'],
      workingDirectory: '.',
      environmentKeys: ['NODE_ENV'],
      timeoutSeconds: 1_800,
    };
  }

  const manager = detection.packageManager;
  if (manager !== 'npm' && manager !== 'pnpm' && manager !== 'yarn') {
    throw new Error('A supported Node package manager is required');
  }
  return {
    id: `baseline-${detection.framework}`,
    executable: manager,
    args:
      manager === 'yarn'
        ? ['exec', detection.framework, detection.framework === 'vitest' ? 'run' : '--runInBand']
        : [
            'exec',
            '--',
            detection.framework,
            detection.framework === 'vitest' ? 'run' : '--runInBand',
          ],
    workingDirectory: '.',
    environmentKeys: ['CI', 'NODE_ENV'],
    timeoutSeconds: 1_800,
  };
}
