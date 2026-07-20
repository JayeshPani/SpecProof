import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const rootPackage = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const webPackage = JSON.parse(
  await readFile(new URL('../apps/web/package.json', import.meta.url), 'utf8'),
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
