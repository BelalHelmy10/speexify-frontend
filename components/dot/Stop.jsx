/**
 * A seat for the travelling dot, used as the full stop of a heading.
 * Without JavaScript it is simply a coral full stop.
 */
export default function Stop({ className = "", halo = true }) {
  return (
    <span
      className={`dot-seat dot-stop ${className}`.trim()}
      data-dot={halo ? "" : "bare"}
      aria-hidden="true"
    />
  );
}
