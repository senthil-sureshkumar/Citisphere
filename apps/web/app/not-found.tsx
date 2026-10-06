import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="not-found-page">
      <div className="brand">
        <i aria-hidden="true" />
        <b>
          Citi<span>Sphere</span>
        </b>
      </div>
      <p className="eyebrow">PAGE NOT FOUND</p>
      <h1>This page is unavailable.</h1>
      <p>The address may be incorrect, or your role may not have access to this area.</p>
      <Link className="button" href="/">
        Return to CitiSphere
      </Link>
    </main>
  );
}
