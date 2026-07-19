import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'SpecProof — Prove the code matches the request',
    template: '%s · SpecProof',
  },
  description:
    'A guided verification workspace for turning software requirements into reproducible evidence.',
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
