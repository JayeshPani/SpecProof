import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const initDirectory = resolve(root, '.superdesign/init');

const read = (path) => readFileSync(resolve(root, path), 'utf8').trimEnd();
const fence = (language, content) => [`\`\`\`${language}`, content, '\`\`\`'].join('\n');
const write = (name, content) =>
  writeFileSync(resolve(initDirectory, name), `${content.trimEnd()}\n`);

mkdirSync(initDirectory, { recursive: true });

write(
  'components.md',
  [
    '# Shared UI components',
    '',
    '## Repository UI profile',
    '',
    '- Framework: React 19 with the Next.js 16 App Router.',
    '- Component system: custom, accessibility-first React components; no third-party component library.',
    '- Styling: one global vanilla-CSS design system with Superdesign tokens and semantic class variants.',
    '- Icons: lucide-react, always paired with labels for semantic state.',
    '',
    '## StatusChip and SystemErrorChip',
    '',
    '- File: `apps/web/src/components/status-chip.tsx`',
    '- Purpose: semantic requirement and system-state labels. Every outcome uses both icon and text.',
    '- Props: `status: RequirementStatus` for `StatusChip`; no props for `SystemErrorChip`.',
    '',
    fence('tsx', read('apps/web/src/components/status-chip.tsx')),
    '',
    '## Reusable CSS primitives',
    '',
    'Buttons, banners, inputs, status chips, metrics, disclosures, tabs, code surfaces, sticky action zones, and the mobile desktop-handoff notice are shared CSS primitives in `apps/web/src/app/globals.css`. Their full implementation is included in `theme.md`.',
  ].join('\n'),
);

write(
  'layouts.md',
  [
    '# Shared layouts',
    '',
    '## Root layout',
    '',
    '- File: `apps/web/src/app/layout.tsx`',
    '- Purpose: document metadata, viewport, global theme, and keyboard skip link.',
    '',
    fence('tsx', read('apps/web/src/app/layout.tsx')),
    '',
    '## DemoExperience application shell',
    '',
    '- File: `apps/web/src/components/demo-experience.tsx`',
    '- Purpose: outside-run dashboards plus the persistent in-run header, stage rail, task column, and Verification Brief. The completed dashboard state preserves original and current coverage.',
    '',
    fence('tsx', read('apps/web/src/components/demo-experience.tsx')),
    '',
    '## StageRail',
    '',
    '- File: `apps/web/src/components/stage-rail.tsx`',
    '- Purpose: exact Project → Intent → Plan → Verify → Resolve → Report rail with complete, current, needs-attention, skipped, and locked states.',
    '',
    fence('tsx', read('apps/web/src/components/stage-rail.tsx')),
    '',
    '## VerificationBrief',
    '',
    '- File: `apps/web/src/components/verification-brief.tsx`',
    '- Purpose: persistent immutable basis, coverage, run identity, and safety context.',
    '',
    fence('tsx', read('apps/web/src/components/verification-brief.tsx')),
  ].join('\n'),
);

const routeRows = [
  [
    '/',
    'apps/web/src/app/page.tsx',
    'RootLayout → DemoExperience',
    'First-use dashboard with one Start verification action.',
  ],
  [
    '/demo/dashboard-resume',
    'apps/web/src/app/demo/[view]/page.tsx',
    'RootLayout → DemoExperience',
    'Returning dashboard sorted by attention priority. `?state=completed` shows original 50% and current 100% coverage.',
  ],
  [
    '/demo/project-connect',
    'same dynamic entry',
    'RunHeader + StageRail + VerificationBrief',
    'Source choice and GitHub/ZIP/demo progressive disclosure.',
  ],
  [
    '/demo/project-pinned',
    'same dynamic entry',
    'in-run shell',
    'Immutable import result and supported stack map.',
  ],
  [
    '/demo/intent-describe',
    'same dynamic entry',
    'in-run shell',
    'Original feature request and optional supporting context.',
  ],
  [
    '/demo/intent-review',
    'same dynamic entry',
    'in-run shell',
    'Inferred-decision gate and four confirmed requirements.',
  ],
  [
    '/demo/plan',
    'same dynamic entry',
    'in-run shell',
    'Files, tests, commands, blockers, permissions, and approval.',
  ],
  [
    '/demo/verify-live',
    'same dynamic entry',
    'in-run shell',
    'Durable live job with reconnect/poll/wait/cancel/system-error states.',
  ],
  [
    '/demo/results',
    'same dynamic entry',
    'in-run shell',
    'Approved partial-failure anchor: 14/14, 2/4, 50%.',
  ],
  [
    '/demo/resolve-evidence',
    'same dynamic entry',
    'in-run shell',
    'Expected/actual, reproduction, test, code, and log evidence.',
  ],
  [
    '/demo/resolve-proposal',
    'same dynamic entry',
    'in-run shell',
    'Fix modes, explicit sandbox approval, and a mobile desktop handoff.',
  ],
  [
    '/demo/resolve-patch',
    'same dynamic entry',
    'in-run shell',
    'Sandbox-only diff, hash, rationale, and recovery states.',
  ],
  [
    '/demo/resolve-complete',
    'same dynamic entry',
    'in-run shell',
    '4/4, 100%, 14/14, 4/4, and zero-regression outcome.',
  ],
  [
    '/demo/report',
    'same dynamic entry',
    'in-run shell',
    'Immutable verified/partial report and exact provenance.',
  ],
  [
    '/demo/publish',
    'same dynamic entry',
    'in-run shell',
    'Explicit GitHub write, idempotency, auth, duplicate, success, and drift states.',
  ],
  ['/_not-found', 'apps/web/src/app/not-found.tsx', 'RootLayout', 'Unknown checkpoint recovery.'],
];

write(
  'routes.md',
  [
    '# Route map',
    '',
    'SpecProof uses the Next.js 16 App Router. The dynamic demo route renders every approved Superdesign checkpoint from a typed `DemoView` value.',
    '',
    '| URL | Entry file | Shared layout | Summary |',
    '| --- | --- | --- | --- |',
    ...routeRows.map(
      ([url, entry, layout, summary]) => `| \`${url}\` | \`${entry}\` | ${layout} | ${summary} |`,
    ),
    '',
    '## Home entry',
    '',
    fence('tsx', read('apps/web/src/app/page.tsx')),
    '',
    '## Dynamic checkpoint router',
    '',
    fence('tsx', read('apps/web/src/app/demo/[view]/page.tsx')),
    '',
    '## Not-found entry',
    '',
    fence('tsx', read('apps/web/src/app/not-found.tsx')),
  ].join('\n'),
);

write(
  'theme.md',
  [
    '# Theme and design system',
    '',
    '## Production global CSS',
    '',
    '- File: `apps/web/src/app/globals.css`',
    '- This is the source of truth for the implemented light-first application theme and responsive behavior.',
    '',
    fence('css', read('apps/web/src/app/globals.css')),
    '',
    '## Canonical Superdesign token CSS',
    '',
    fence('css', read('.superdesign/globals.css')),
    '',
    '## Approved design-system specification',
    '',
    fence('markdown', read('.superdesign/design-system.md')),
  ].join('\n'),
);
