import { describe, expect, it } from 'vitest';

import { detectTestStack, determineBaselineCommand } from '../src/index.js';

describe('supported test stack detection', () => {
  it.each([
    ['uv.lock', 'uv'],
    ['poetry.lock', 'poetry'],
    ['requirements.txt', 'pip'],
  ] as const)('detects Python 3.11–3.13 / Pytest with %s', (lockfile, manager) => {
    const detection = detectTestStack({
      files: ['pyproject.toml', lockfile, 'tests/test_auth.py'],
      pythonVersion: '3.11.13',
      pyproject: '[tool.pytest.ini_options]\naddopts = "-q"',
    });

    expect(detection).toMatchObject({
      supported: true,
      runtime: 'python',
      packageManager: manager,
      framework: 'pytest',
      blockers: [],
    });
    expect(determineBaselineCommand(detection)).toMatchObject({
      executable: 'python',
      args: ['-m', 'pytest', '-q'],
    });
  });

  it.each([
    ['package-lock.json', 'npm', 'jest'],
    ['pnpm-lock.yaml', 'pnpm', 'vitest'],
    ['yarn.lock', 'yarn', 'node_test'],
  ] as const)('detects Node 22/24 with %s and %s', (lockfile, manager, framework) => {
    const detection = detectTestStack({
      files: ['package.json', lockfile, 'test/auth.test.js'],
      nodeVersion: '22.18.0',
      packageJson: {
        scripts: { test: framework === 'node_test' ? 'node --test' : framework },
        devDependencies: framework === 'node_test' ? {} : { [framework]: '1.0.0' },
      },
    });

    expect(detection).toMatchObject({
      supported: true,
      runtime: 'node',
      packageManager: manager,
      framework,
      blockers: [],
    });
  });

  it('returns explicit blockers for unsupported or unsafe repositories', () => {
    const detection = detectTestStack({
      files: ['package.json', 'Dockerfile', 'docker-compose.yml'],
      nodeVersion: '20.19.0',
      packageJson: { scripts: { test: 'vitest' }, devDependencies: { vitest: '1.0.0' } },
    });

    expect(detection.supported).toBe(false);
    expect(detection.blockers).toEqual(
      expect.arrayContaining([
        'unlocked_dependencies',
        'unsupported_node_version',
        'custom_dockerfile',
        'external_services',
      ]),
    );
  });
});
