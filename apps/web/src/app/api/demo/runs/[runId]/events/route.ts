import { NextResponse } from 'next/server';

import {
  ApiValidationError,
  DEMO_RUN_ID,
  formatServerSentEvents,
  replayDemoEvents,
} from '@/server/demo-control-plane';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  if (runId !== DEMO_RUN_ID) {
    return NextResponse.json(
      { error: { code: 'RUN_NOT_FOUND', message: 'The requested run does not exist.' } },
      { status: 404 },
    );
  }

  try {
    const replay = replayDemoEvents(request.headers.get('last-event-id'));
    return new Response(`retry: 5000\n\n${formatServerSentEvents(replay.events)}`, {
      headers: {
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'Content-Type': 'text/event-stream; charset=utf-8',
        'X-Last-Event-ID': String(replay.nextLastEventId),
      },
    });
  } catch (error) {
    if (error instanceof ApiValidationError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status },
      );
    }
    throw error;
  }
}
