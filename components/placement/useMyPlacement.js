"use client";

// The learner's report and where they are (not started, under review,
// preparing or published). It's one request, so a page never has to guess from
// half an answer. Until the server answers, this stays "loading" or "error",
// never a state that could tell the learner something untrue.
import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";

const STATES = new Set(["not_started", "under_review", "preparing", "published"]);
const LOADING = { status: "loading", state: null, report: null };

export default function useMyPlacement(userId) {
  const [value, setValue] = useState(LOADING);
  const run = useRef(0);

  const reload = useCallback(async () => {
    if (!userId) return;
    const mine = ++run.current;
    setValue(LOADING);
    try {
      const { data } = await api.get("/me/placement-report");
      if (mine !== run.current) return;
      const report = data?.report || null;
      const state = report ? "published" : data?.state;
      if (!STATES.has(state)) throw new Error("Unexpected placement state");
      setValue({ status: "ready", state, report });
    } catch {
      if (mine === run.current) setValue({ status: "error", state: null, report: null });
    }
  }, [userId]);

  useEffect(() => {
    void reload();
    const runs = run;
    return () => { runs.current += 1; };
  }, [reload]);

  return { ...value, reload };
}
