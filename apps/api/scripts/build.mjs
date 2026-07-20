import assert from 'node:assert/strict';
import { access, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const packageRoot = new URL('../', import.meta.url);
const outputDirectory = new URL('dist/', packageRoot);
const entrypoint = new URL('dist/index.js', packageRoot);

await rm(outputDirectory, { recursive: true, force: true });

const compilation = spawnSync('tsc', ['-p', 'tsconfig.json'], {
  cwd: packageRoot,
  encoding: 'utf8',
});
if (compilation.stdout) process.stdout.write(compilation.stdout);
if (compilation.stderr) process.stderr.write(compilation.stderr);
if (compilation.status !== 0) process.exit(compilation.status ?? 1);

await assert.doesNotReject(
  access(entrypoint),
  'TypeScript build completed without emitting dist/index.js.',
);
process.stdout.write('Verified emitted API entrypoint: apps/api/dist/index.js\n');
