export default function Loading() {
  return (
    <div className="page animate-pulse py-8" aria-busy="true" aria-label="Loading restaurant">
      <div className="h-48 rounded-3xl bg-sand" />
      <div className="mt-6 h-8 w-1/3 rounded-lg bg-sand" />
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-28 rounded-2xl bg-sand" />
        ))}
      </div>
    </div>
  );
}
