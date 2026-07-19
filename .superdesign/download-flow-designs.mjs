import { mkdirSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const manifest = JSON.parse(readFileSync(new URL('./flow-results.json', import.meta.url), 'utf8'));
const drafts = Object.values(manifest.batches).flat();
const outputDirectory = new URL('./drafts/flow/', import.meta.url);

mkdirSync(outputDirectory, { recursive: true });

function slugify(title) {
  return title
    .normalize('NFKD')
    .replace(/[—–]/g, '-')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

function downloadDraft(draft, index) {
  const prefix = String(index + 1).padStart(2, '0');
  const outputPath = new URL(`${prefix}-${slugify(draft.title)}.html`, outputDirectory);

  return new Promise((resolve, reject) => {
    const child = spawn(
      'npx',
      [
        '--yes',
        '@superdesign/cli@latest',
        'get-design',
        '--draft-id',
        draft.draftId,
        '--output',
        outputPath.pathname,
      ],
      { cwd: new URL('..', import.meta.url), stdio: 'inherit' },
    );

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`get-design failed for ${draft.title} (${code})`));
      }
    });
  });
}

const concurrency = 4;
let nextIndex = 0;

async function worker() {
  while (nextIndex < drafts.length) {
    const index = nextIndex;
    nextIndex += 1;
    await downloadDraft(drafts[index], index);
  }
}

await Promise.all(Array.from({ length: Math.min(concurrency, drafts.length) }, () => worker()));
