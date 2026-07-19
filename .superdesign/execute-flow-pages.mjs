import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const batchName = process.argv[2];
const useInstalledCli = process.argv[3] === '--installed-cli';
const manifest = JSON.parse(readFileSync(new URL('./flow-pages.json', import.meta.url), 'utf8'));
const pages = manifest.batches[batchName];

if (!Array.isArray(pages) || pages.length === 0) {
  console.error(`Unknown or empty flow batch: ${batchName ?? '<missing>'}`);
  process.exit(1);
}

const result = spawnSync(
  useInstalledCli ? 'superdesign' : 'npx',
  [
    ...(useInstalledCli ? [] : ['--yes', '@superdesign/cli@latest']),
    'execute-flow-pages',
    '--draft-id',
    manifest.anchorDraftId,
    '--pages',
    JSON.stringify(pages),
    '--context-file',
    manifest.designSystem,
    manifest.tokenCss,
    '--json',
  ],
  {
    cwd: new URL('..', import.meta.url),
    stdio: 'inherit',
  },
);

if (result.error) {
  console.error(result.error.message);
}

process.exit(result.status ?? 1);
