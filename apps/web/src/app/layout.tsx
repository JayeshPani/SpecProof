import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import { WEB_RUNTIME_CONFIG } from '@/server/runtime-config.server';

import './globals.css';

void WEB_RUNTIME_CONFIG;

const prototypeTitle = 'SpecProof — interactive verification prototype';
const prototypeDescription =
  'SpecProof is an interactive verification prototype for turning software requirements into deterministic, reproducible evidence.';

function metadataBaseFromAppUrl(value: string | undefined) {
  if (!value) return undefined;

  try {
    const url = new URL(value);
    const isHttp = url.protocol === 'http:' || url.protocol === 'https:';
    const hasCredentials = url.username.length > 0 || url.password.length > 0;
    return isHttp && !hasCredentials ? url : undefined;
  } catch {
    return undefined;
  }
}

const metadataBase = metadataBaseFromAppUrl(process.env.APP_URL);

export const metadata: Metadata = {
  ...(metadataBase
    ? {
        alternates: { canonical: metadataBase },
        metadataBase,
      }
    : {}),
  title: {
    default: 'SpecProof — Prove the code matches the request',
    template: '%s · SpecProof',
  },
  description:
    'A guided verification workspace for turning software requirements into reproducible evidence.',
  openGraph: {
    title: prototypeTitle,
    description: prototypeDescription,
    siteName: 'SpecProof',
    type: 'website',
    ...(metadataBase ? { url: metadataBase } : {}),
  },
  twitter: {
    card: 'summary',
    title: prototypeTitle,
    description: prototypeDescription,
  },
};

export const viewport: Viewport = {
  colorScheme: 'light',
  themeColor: '#E3E2DE',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
