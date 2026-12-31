"use client";

import { usePathname } from "next/navigation";
import Spinner from "@/components/Spinner";

export default function GlobalLoading() {
  return <Spinner label={usePathname()?.startsWith("/ar") ? "لحظة واحدة…" : "One moment…"} />;
}
