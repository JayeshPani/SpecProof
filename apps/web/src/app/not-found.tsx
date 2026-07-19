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
