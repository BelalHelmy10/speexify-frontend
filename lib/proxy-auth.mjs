export const AUTH_STATE = {
  AUTHENTICATED: "authenticated",
  UNAUTHENTICATED: "unauthenticated",
  UNAVAILABLE: "unavailable",
};

function unavailable() {
  return {state: AUTH_STATE.UNAVAILABLE, user: null};
}

export async function fetchSessionUser({
  cookieHeader,
  apiBase,
  timeoutMs = 2500,
  fetchImpl = globalThis.fetch,
}) {
  if (!cookieHeader) {
    return {state: AUTH_STATE.UNAUTHENTICATED, user: null};
  }

  const controller = new AbortController();
  let timer;

  try {
    const base = String(apiBase || "").replace(/\/+$/, "").replace(/\/api$/, "");
    const response = await Promise.race([
      Promise.resolve().then(() => fetchImpl(`${base}/api/auth/me`, {
        method: "GET",
        headers: {
          cookie: cookieHeader,
          "cache-control": "no-store",
        },
        cache: "no-store",
        signal: controller.signal,
      })),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Auth check timed out."));
        }, timeoutMs);
      }),
    ]);

    if (response.status === 401 || response.status === 403) {
      return {state: AUTH_STATE.UNAUTHENTICATED, user: null};
    }

    if (!response.ok) return unavailable();

    let data;
    try {
      data = await response.json();
    } catch {
      return unavailable();
    }

    return data?.user
      ? {state: AUTH_STATE.AUTHENTICATED, user: data.user}
      : {state: AUTH_STATE.UNAUTHENTICATED, user: null};
  } catch {
    return unavailable();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The session cookie is SameSite=Strict, so a browser arriving from another
 * site (an email in the browser, a payment page, Google) doesn't send it, and
 * a signed-in person looks signed out. Loading the same address again from our
 * own page sends it. That second request comes from this site, so it can't
 * repeat, and someone who really is signed out then gets the login form.
 */
export function needsSameSiteReload({method, hasSessionCookie, onPrivatePage, fetchSite, fetchMode}) {
  return method === "GET" && onPrivatePage && !hasSessionCookie && fetchSite === "cross-site" && fetchMode === "navigate";
}

/**
 * That page. The address is set aside first: with a "#part" at its end, going
 * to the same address would only scroll, not load it.
 */
export function sameSiteReloadPage(nonce) {
  return `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Speexify</title><script nonce="${nonce}">var to=location.href;history.replaceState(null,"","/");location.replace(to)</script>`;
}

export function buildLoginRedirect(requestUrl, {pathname, searchParams, isArabic}) {
  const destination = new URL(requestUrl);
  destination.pathname = isArabic ? "/ar/login" : "/login";
  destination.search = "";

  const query = searchParams?.toString?.() || "";
  const originalPathWithQuery = pathname + (query ? `?${query}` : "");
  destination.searchParams.set("next", originalPathWithQuery);
  return destination;
}
