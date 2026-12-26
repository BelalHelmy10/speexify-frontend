// The first list of the picker while the library loads.
export default function ResourcesLoading() {
  return (
    <main className="spx-resources-page spx-resources-page--tree" aria-busy="true">
      <div className="mt-loading" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((row) => (
          <i key={row} style={{ animationDelay: `${row * 80}ms` }} />
        ))}
      </div>
    </main>
  );
}
