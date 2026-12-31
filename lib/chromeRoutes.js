export function normalizeLocalizedPath(pathname) {
  return (pathname || "/").replace(/^\/ar(?=\/|$)/, "") || "/";
}

export function isFocusedWorkspacePath(pathname) {
  const normalized = normalizeLocalizedPath(pathname);
  return (
    normalized === "/resources/prep" ||
    normalized.startsWith("/resources/prep/") ||
    normalized === "/lesson-maker/present" ||
    normalized === "/lesson-maker/slides" ||
    normalized === "/lesson-maker/card" ||
    normalized === "/classroom" ||
    normalized.startsWith("/classroom/")
  );
}

/** Pages where the support panel can open: not in a lesson, sign-up steps or a session's own page. */
export function hasSupportWidget(pathname) {
  const normalized = normalizeLocalizedPath(pathname);
  return !(
    normalized === "/onboarding" ||
    normalized.startsWith("/dashboard/sessions/") ||
    isFocusedWorkspacePath(pathname)
  );
}
