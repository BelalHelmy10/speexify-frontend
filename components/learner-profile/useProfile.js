"use client";

import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";

/** Loads a page's data: { data, setData, error, load }. `error` is the server's code, or "failed". */
export default function useProfile(url) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const res = await api.get(url, { params: { t: Date.now() } });
      setData(res.data);
      setError("");
    } catch (err) {
      setError(err?.response?.data?.code || "failed");
    }
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the page's data is loaded once it is open
    load();
  }, [load]);
  return { data, setData, error, load };
}
