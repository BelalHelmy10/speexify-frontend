import api from "@/lib/api";

/** The server's own words when it has some, and ours when it doesn't. */
export const apiError = (error, fallback) => {
  const data = error?.response?.data;
  const detail = data?.details?.[0]?.message;
  if (error?.response?.status >= 500 && !data?.code) return fallback;
  return detail || data?.error || fallback;
};
export default api;
