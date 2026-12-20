import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page py-20 text-center">
      <p className="text-6xl" aria-hidden>🥄</p>
      <h1 className="mt-4 text-3xl font-extrabold">Page not found</h1>
      <p className="mt-2 text-muted">This page does not exist or the restaurant is no longer on Karote.</p>
      <Link href="/" className="btn-primary mt-6">Back to restaurants</Link>
    </div>
  );
}
