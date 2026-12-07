export class ApiError extends Error {
  constructor(message: string, public code?: string) { super(message); this.name = "ApiError"; }
}
export async function api<T = { ok?: boolean; id?: string }>(url: string, options?: RequestInit) {
  const response = await fetch(practiceApiPath(url), { ...options, cache: "no-store" });
  const result = await response.json() as T & { error?: string; code?: string };
  if (!response.ok) throw new ApiError(result.error || "Something went wrong. Please try again.", result.code);
  return result;
}
export function clearReturnFragment() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  params.delete("return");
  const rest = params.toString();
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search + (rest ? `#${rest}` : ""));
}

export function practiceApiPath(path: string) {
  const source = new URL(path, "https://practice.internal");
  if (source.origin !== "https://practice.internal" || !source.pathname.startsWith("/api/")) throw new ApiError("Something went wrong. Please try again.");
  const params = new URLSearchParams({ resource: source.pathname.slice(5) });
  if (source.searchParams.has("offset")) params.set("offset", source.searchParams.get("offset")!);
  return `/api/practice?${params.toString()}`;
}
