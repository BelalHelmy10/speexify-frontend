// An empty shelf while the library loads.
export default function ResourcesLoading() {
  return (
    <main className="spx-resources-page spx-resources-page--shelf" aria-busy="true">
      <div className="bs-loading" aria-hidden="true">
        {[62, 70, 78, 66, 82, 74, 88, 72, 80, 68, 76, 84, 70, 78, 64, 86, 74, 68, 80, 72].map((height, index) => (
          <i key={index} style={{ height: `${height}%`, animationDelay: `${index * 60}ms` }} />
        ))}
      </div>
    </main>
  );
}
