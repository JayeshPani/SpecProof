import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';

async function reservePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert(address && typeof address !== 'string');
  const port = address.port;
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

const port = await reservePort();
const child = spawn(process.execPath, ['dist/index.js'], {
  cwd: new URL('../', import.meta.url),
  env: {
    ...process.env,
    NODE_ENV: 'production',
    SPECPROOF_RUNTIME_MODE: 'live',
    SPECPROOF_ENVIRONMENT: 'staging',
    DATABASE_URL: 'postgresql://specproof:specproof@127.0.0.1:9/specproof',
    SPECPROOF_BFF_SECRET: 'smoke-test-bff-secret-32-characters',
    SPECPROOF_WEB_ORIGIN: 'https://specproof.example',
    RENDER_GIT_COMMIT: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    PORT: String(port),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let stdout = '';
let stderr = '';
child.stdout.on('data', (chunk) => (stdout += String(chunk)));
child.stderr.on('data', (chunk) => (stderr += String(chunk)));

try {
  let response;
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) break;
    try {
      response = await fetch(`http://127.0.0.1:${port}/health/live`, {
        signal: AbortSignal.timeout(250),
      });
      if (response.ok) break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  assert(response, `Compiled API did not start. stdout=${stdout} stderr=${stderr}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(await response.json(), { status: 'ok' });

  child.kill('SIGTERM');
  const exitCode = await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Compiled API did not stop after SIGTERM.')), 5000),
    ),
  ]);
  assert.equal(exitCode, 0, `Compiled API exited unexpectedly. stdout=${stdout} stderr=${stderr}`);
  process.stdout.write(`Compiled API liveness smoke passed on 0.0.0.0:${port}.\n`);
} finally {
  if (child.exitCode === null) child.kill('SIGKILL');
}
