# Route map

SpecProof uses the Next.js 16 App Router. The dynamic demo route renders every approved Superdesign checkpoint from a typed `DemoView` value.

| URL | Entry file | Shared layout | Summary |
| --- | --- | --- | --- |
| `/` | `apps/web/src/app/page.tsx` | RootLayout → DemoExperience | First-use dashboard with one Start verification action. |
| `/demo/dashboard-resume` | `apps/web/src/app/demo/[view]/page.tsx` | RootLayout → DemoExperience | Returning dashboard sorted by attention priority. `?state=completed` shows original 50% and current 100% coverage. |
| `/demo/project-connect` | `same dynamic entry` | RunHeader + StageRail + VerificationBrief | Source choice and GitHub/ZIP/demo progressive disclosure. |
| `/demo/project-pinned` | `same dynamic entry` | in-run shell | Immutable import result and supported stack map. |
| `/demo/intent-describe` | `same dynamic entry` | in-run shell | Original feature request and optional supporting context. |
| `/demo/intent-review` | `same dynamic entry` | in-run shell | Inferred-decision gate and four confirmed requirements. |
| `/demo/plan` | `same dynamic entry` | in-run shell | Files, tests, commands, blockers, permissions, and approval. |
| `/demo/verify-live` | `same dynamic entry` | in-run shell | Durable live job with reconnect/poll/wait/cancel/system-error states. |
| `/demo/results` | `same dynamic entry` | in-run shell | Approved partial-failure anchor: 14/14, 2/4, 50%. |
| `/demo/resolve-evidence` | `same dynamic entry` | in-run shell | Expected/actual, reproduction, test, code, and log evidence. |
| `/demo/resolve-proposal` | `same dynamic entry` | in-run shell | Fix modes, explicit sandbox approval, and a mobile desktop handoff. |
| `/demo/resolve-patch` | `same dynamic entry` | in-run shell | Sandbox-only diff, hash, rationale, and recovery states. |
| `/demo/resolve-complete` | `same dynamic entry` | in-run shell | 4/4, 100%, 14/14, 4/4, and zero-regression outcome. |
| `/demo/report` | `same dynamic entry` | in-run shell | Immutable verified/partial report and exact provenance. |
| `/demo/publish` | `same dynamic entry` | in-run shell | Explicit GitHub write, idempotency, auth, duplicate, success, and drift states. |
| `/_not-found` | `apps/web/src/app/not-found.tsx` | RootLayout | Unknown checkpoint recovery. |

## Home entry

```tsx
import { DemoExperience } from '@/components/demo-experience';

export default function HomePage() {
  return <DemoExperience view="dashboard-new" />;
}
```

## Dynamic checkpoint router

```tsx
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { DemoExperience } from '@/components/demo-experience';
import type { OperationalState } from '@/components/demo-view-content';
import { DEMO_VIEWS, getStagePresentation, isDemoView } from '@/lib/demo-journey';

const OPERATIONAL_STATES = [
  'default',
  'connecting',
  'reconnecting',
  'polling',
  'waiting',
  'cancelled',
  'system-error',
  'drift',
  'completed',
] as const satisfies readonly OperationalState[];

type PageProps = {
  params: Promise<{ view: string }>;
  searchParams: Promise<{ state?: string }>;
};

export function generateStaticParams() {
  return DEMO_VIEWS.filter((view) => view !== 'dashboard-new').map((view) => ({ view }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { view } = await params;
  if (!isDemoView(view)) return {};
  return { title: getStagePresentation(view).title };
}

export default async function DemoViewPage({ params, searchParams }: PageProps) {
  const [{ view }, query] = await Promise.all([params, searchParams]);
  if (!isDemoView(view)) notFound();

  const requestedState = query.state ?? 'default';
  const operationalState = (OPERATIONAL_STATES as readonly string[]).includes(requestedState)
    ? (requestedState as OperationalState)
    : 'default';

  return <DemoExperience view={view} operationalState={operationalState} />;
}
```

## Not-found entry

```tsx
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="not-found" id="main-content">
      <p className="eyebrow">404 · Unknown checkpoint</p>
      <h1>This verification view does not exist.</h1>
      <p>Return to the guided dashboard and continue from the current actionable stage.</p>
      <Link className="button button-primary" href="/">
        Return to dashboard
      </Link>
    </main>
  );
}
```
