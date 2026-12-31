/** Loading: three dots, one of them speaking. */
export default function Spinner({ label = "Loading…" }) {
  return (
    <div className="spx-wait" role="status">
      <span aria-hidden="true"><i /><i /><i /></span>
      <span className="spx-wait__label">{label}</span>
    </div>
  );
}
