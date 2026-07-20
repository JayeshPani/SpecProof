import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const rootPackage = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const webPackage = JSON.parse(
  await readFile(new URL('../apps/web/package.json', import.meta.url), 'utf8'),
);
const apiPackage = JSON.parse(
  await readFile(new URL('../apps/api/package.json', import.meta.url), 'utf8'),
);

test('root typecheck creates generated dependencies before workspace typechecks', () => {
  assert.match(
    rootPackage.scripts.typecheck,
    /^pnpm --filter @specproof\/contracts build && pnpm --filter @specproof\/database prisma:generate && pnpm -r --if-present typecheck$/,
  );
});

test('the repository verification path includes the ordered root typecheck', () => {
  assert.match(rootPackage.scripts.verify, /(?:^|&&\s*)pnpm typecheck(?:\s*&&|$)/);
});

test('the repository verification path supplies an explicit fixture build environment', () => {
  assert.match(
    rootPackage.scripts.verify,
    /SPECPROOF_RUNTIME_MODE=fixture SPECPROOF_ENVIRONMENT=staging APP_URL=http:\/\/localhost:3000 pnpm build$/,
  );
});

test('the standalone Vercel web build creates the contracts distribution first', () => {
  assert.equal(webPackage.scripts.prebuild, 'pnpm --filter @specproof/contracts build');
});

test('the repository root exposes the deployed Next.js version to Vercel framework detection', () => {
  assert.equal(rootPackage.devDependencies.next, webPackage.dependencies.next);
});

test('the repository pins Render Node 24 while bounding local engines to supported Node lines', async () => {
  assert.equal(await readFile(new URL('../.node-version', import.meta.url), 'utf8'), '24.14.1\n');
  assert.equal(rootPackage.engines.node, '22.x || 24.x');
  assert.equal(apiPackage.engines?.node, undefined);
});

test('the Render Blueprint provisions only the native API and private PostgreSQL 17', async () => {
  const blueprint = await readFile(new URL('../render.yaml', import.meta.url), 'utf8');
  assert.match(blueprint, /type:\s*web\s+name:\s*specproof-api\s+runtime:\s*node/);
  assert.match(blueprint, /plan:\s*free/);
  assert.match(blueprint, /region:\s*singapore/);
  assert.match(blueprint, /healthCheckPath:\s*\/health\/ready/);
  assert.match(blueprint, /autoDeployTrigger:\s*checksPass/);
  assert.match(blueprint, /buildFilter:[\s\S]*paths:[\s\S]*apps\/api\/\*\*/);
  assert.doesNotMatch(blueprint, /type:\s*(?:worker|redis)\b/);
  assert.doesNotMatch(blueprint, /(?:OPENAI|GITHUB|AWS)_[A-Z_]+/);

  assert.match(blueprint, /name:\s*specproof-postgres/);
  assert.match(blueprint, /postgresMajorVersion:\s*["']?17["']?/);
  assert.match(blueprint, /ipAllowList:\s*\[\]/);
});

test('the Render service pins runtime, frozen install, ordered builds, and start-time migration', async () => {
  const blueprint = await readFile(new URL('../render.yaml', import.meta.url), 'utf8');
  assert.match(blueprint, /key:\s*NODE_VERSION\s+value:\s*["']?24\.14\.1["']?/);
  assert.match(blueprint, /buildCommand:.*pnpm install --frozen-lockfile/);
  assert.match(blueprint, /buildCommand:.*@specproof\/database prisma:generate/);
  assert.match(
    blueprint,
    /buildCommand:.*@specproof\/contracts build.*@specproof\/database build.*@specproof\/api build/,
  );
  assert.match(
    blueprint,
    /startCommand:.*@specproof\/database prisma:migrate:deploy.*@specproof\/api start/,
  );
});

test('the Render Blueprint binds only baseline runtime variables with generated and prompted values', async () => {
  const blueprint = await readFile(new URL('../render.yaml', import.meta.url), 'utf8');
  assert.match(
    blueprint,
    /key:\s*DATABASE_URL\s+fromDatabase:\s+name:\s*specproof-postgres\s+property:\s*connectionString/,
  );
  assert.match(blueprint, /key:\s*SPECPROOF_BFF_SECRET\s+generateValue:\s*true/);
  assert.match(blueprint, /key:\s*SPECPROOF_WEB_ORIGIN\s+sync:\s*false/);
  assert.match(blueprint, /key:\s*SPECPROOF_RUNTIME_MODE\s+value:\s*live/);
  assert.match(blueprint, /key:\s*SPECPROOF_ENVIRONMENT\s+value:\s*staging/);
  assert.doesNotMatch(blueprint, /key:\s*SPECPROOF_RELEASE/);
});

test('the free Render migration limitation and paid production replacement are documented', async () => {
  const deploymentGuide = await readFile(
    new URL('../docs/deployment/render.md', import.meta.url),
    'utf8',
  );
  assert.match(deploymentGuide, /free.*startCommand.*migration/is);
  assert.match(deploymentGuide, /paid.*preDeployCommand/is);
});
