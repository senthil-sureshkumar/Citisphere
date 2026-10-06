'use client';

import { useEffect } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import Link from 'next/link';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('CitiSphere interface error', { digest: error.digest });
  }, [error]);
  return (
    <main className="route-error">
      <section>
        <span>
          <AlertTriangle size={24} />
        </span>
        <p className="eyebrow">Workspace interrupted</p>
        <h1>We couldn’t finish loading this view.</h1>
        <p>
          Your data was not changed. Try the request again. If it continues, share the time of the error with your
          CitiSphere administrator.
        </p>
        <button className="button" onClick={reset}>
          <RotateCcw size={17} /> Try again
        </button>
        <Link href="/">Return to CitiSphere</Link>
      </section>
    </main>
  );
}
