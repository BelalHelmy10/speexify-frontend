/** A block of dots: sessions, people, weeks. `me` marks the coral one. */
export default function DotGrid({ count, columns, me = -1, className = "" }) {
  return (
    <div className={`dx-dots ${className}`.trim()} style={{ "--c": columns }} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{ "--i": i }} className={i === me ? "is-me" : undefined} />
      ))}
    </div>
  );
}
