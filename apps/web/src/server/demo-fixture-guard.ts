import { NextResponse } from 'next/server';

import { WEB_RUNTIME_CONFIG } from './runtime-config.server';

const NOT_FOUND_ENVELOPE = {
  error: {
    code: 'NOT_FOUND',
    message: 'The requested resource was not found.',
  },
} as const;

export function guardDemoFixtureRoute() {
  if (WEB_RUNTIME_CONFIG.runtimeMode === 'fixture') return null;

  return NextResponse.json(NOT_FOUND_ENVELOPE, {
    status: 404,
    headers: { 'Cache-Control': 'no-store' },
  });
}
