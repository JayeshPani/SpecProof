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
