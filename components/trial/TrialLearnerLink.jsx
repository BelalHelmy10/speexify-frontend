"use client";

// Links a trial booking to the learner's account. Accounts with the same phone
// number are listed first, but nothing is linked until an admin chooses one
// and saves.
import { useEffect, useState } from "react";
import api from "@/lib/api";
import LearnerLink from "@/components/admin/LearnerLink";

export default function TrialLearnerLink({ bookingId, value, onChange, c }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState({ status: "idle", items: [] });
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    const timer = setTimeout(async () => {
      setFound({ status: "loading", items: [] });
      try {
        const { data } = await api.get(`/admin/trial-bookings/${bookingId}/learners`, { params: { q } });
        if (alive) setFound({ status: "ready", items: data.items || [] });
      } catch {
        if (alive) setFound({ status: "error", items: [] });
      }
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [open, q, bookingId]);

  const choose = (learner) => {
    onChange(learner);
    setChanged(true);
    setOpen(false);
    setQ("");
  };

  return (
    <fieldset className="ta-learner">
      <legend>{c.learnerAccount}</legend>
      <p className="ta-hint">{c.learnerHint}</p>
      {value ? (
        <div className="ta-learner__row">
          <span><strong><bdi><LearnerLink id={value.id}>{value.name || value.email}</LearnerLink></bdi></strong> <small><bdi>{value.email}</bdi></small></span>
          <button type="button" onClick={() => choose(null)}>{c.learnerUnlink}</button>
        </div>
      ) : !open ? (
        <button type="button" onClick={() => setOpen(true)}>{c.learnerFind}</button>
      ) : (
        <>
          <input
            type="search"
            aria-label={c.learnerSearch}
            placeholder={c.learnerSearch}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            // Enter searches here instead of saving the booking.
            onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }}
          />
          <div aria-live="polite">
            {found.status === "loading" ? <p className="ta-hint">{c.loading}</p> : null}
            {found.status === "error" ? <p className="ta-warning">{c.learnerFailed}</p> : null}
            {found.status === "ready" && !found.items.length ? <p className="ta-hint">{c.learnerNone}</p> : null}
            {found.items.map((u) => (
              <div key={u.id} className="ta-learner__row">
                <span>
                  <strong><bdi>{u.name || u.email}</bdi></strong> <small><bdi>{u.email}</bdi></small>
                  {u.samePhone ? <span className="ta-badge">{c.learnerSame}</span> : null}
                </span>
                <button type="button" onClick={() => choose({ id: u.id, name: u.name, email: u.email })}>{c.learnerLink}</button>
              </div>
            ))}
          </div>
        </>
      )}
      {changed ? <p className="ta-hint" role="status">{c.learnerSave}</p> : null}
    </fieldset>
  );
}
