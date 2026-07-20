import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

const prototypeTitle = 'SpecProof — interactive verification prototype';
const prototypeDescription =
  'SpecProof is an interactive verification prototype for turning software requirements into deterministic, reproducible evidence.';

function metadataBaseFromAppUrl(value: string | undefined) {
  if (!value) return undefined;

  try {
    const url = new URL(value);
    return url.origin === 'null' ? undefined : url;
  } catch {
    return undefined;
  }
}

const metadataBase = metadataBaseFromAppUrl(process.env.APP_URL);

export const metadata: Metadata = {
  ...(metadataBase ? { metadataBase } : {}),
  title: {
    default: 'SpecProof — Prove the code matches the request',
    template: '%s · SpecProof',
  },
  description:
    'A guided verification workspace for turning software requirements into reproducible evidence.',
  openGraph: {
    title: prototypeTitle,
    description: prototypeDescription,
    type: 'website',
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
