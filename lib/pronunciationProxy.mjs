export const PRACTICE_SERVICE_ORIGIN = "https://pronunciation-practice-belal.belal-he-helmy.chatgpt.site";
export const MAX_PRACTICE_AUDIO_BYTES = 3 * 1024 * 1024;
const uploadLimit = MAX_PRACTICE_AUDIO_BYTES + 65536;
const idPath = /^submissions\/[a-f0-9-]{36}$/;
const audioPath = /^submissions\/[a-f0-9-]{36}\/audio$/;
const tokenPattern = /^[a-f0-9]{64}$/;

function json(error, status, headers = {}) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...headers } });
}
function allowedMethods(resource) {
  if (resource === "bootstrap") return ["GET"];
  if (resource === "submissions") return ["GET", "POST"];
  if (resource === "return-link" || resource === "return-link/restore") return ["POST"];
  if (idPath.test(resource)) return ["DELETE"];
  if (audioPath.test(resource)) return ["GET"];
  return [];
}
function guestCookie(request) {
  const value = request.headers.get("cookie")?.split(";").map(part => part.trim()).find(part => part.startsWith("practice_visitor="))?.slice("practice_visitor=".length);
  return value && tokenPattern.test(value) ? `practice_visitor=${value}` : null;
}
async function boundedBody(request, limit) {
  if (!request.body) return undefined;
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) { await reader.cancel(); throw new RangeError("payload"); }
    chunks.push(value);
  }
  const result = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}
function responseCookie(headers, localHttp) {
  const values = typeof headers.getSetCookie === "function" ? headers.getSetCookie() : [headers.get("set-cookie") || ""];
  for (const value of values) {
    const match = value.match(/(?:^|,\s*)practice_visitor=([a-f0-9]{64})(?:;|$)/);
    if (match) return `practice_visitor=${match[1]}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${localHttp ? "" : "; Secure"}`;
  }
  return null;
}

// The public website only forwards guest operations. Website login cookies,
// authorization headers, coach identity and arbitrary upstream URLs never cross
// this boundary; coach review remains at the existing authenticated dashboard.
export function createPronunciationProxy({ fetchImpl = fetch, serviceOrigin = PRACTICE_SERVICE_ORIGIN } = {}) {
  return async function handle(request) {
    const current = new URL(request.url);
    const resource = current.searchParams.get("resource") || "";
    const methods = allowedMethods(resource);
    if (!methods.length) return json("Practice resource not found.", 404);
    if (!methods.includes(request.method)) return json("This action is not available here.", 405, { Allow: methods.join(", ") });
    // Next normalizes loopback URLs to localhost; the browser still sends its
    // actual Host/Origin (including IPv6). Compare against that same authority.
    const expectedOrigin = new URL(`${current.protocol}//${request.headers.get("host") || current.host}`).origin;
    if (request.method !== "GET" && request.headers.get("origin") !== expectedOrigin) return json("Please use the practice page.", 403);
    const limit = resource === "submissions" ? uploadLimit : 2048;
    if (request.method !== "GET" && Number(request.headers.get("content-length")) > limit) return json("That recording is too large. Please record a shorter take.", 413);
    const target = new URL(`/api/${resource}`, serviceOrigin);
    if (resource === "submissions" && request.method === "GET") {
      const offset = Number(current.searchParams.get("offset"));
      target.searchParams.set("offset", String(Number.isFinite(offset) ? Math.max(0, Math.min(100000, Math.floor(offset))) : 0));
    }
    const headers = new Headers({ Origin: new URL(serviceOrigin).origin });
    const cookie = guestCookie(request);
    if (cookie) headers.set("Cookie", cookie);
    for (const name of ["content-type", "range"]) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    try {
      const body = request.method === "GET" ? undefined : await boundedBody(request, limit);
      const upstream = await fetchImpl(target, { method: request.method, headers, body, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(25000) });
      const contentType = upstream.headers.get("content-type") || "";
      if (upstream.status >= 300 && upstream.status < 400 || !/^(application\/json|audio\/)/i.test(contentType)) {
        await upstream.body?.cancel();
        return json("Unable to load practice. Please refresh in a moment.", 503);
      }
      const outgoing = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
      for (const name of ["content-type", "content-range", "accept-ranges", "content-disposition"]) {
        const value = upstream.headers.get(name);
        if (value) outgoing.set(name, value);
      }
      const localHttp = current.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(current.hostname);
      const setCookie = responseCookie(upstream.headers, localHttp);
      if (setCookie) outgoing.set("Set-Cookie", setCookie);
      return new Response(upstream.body, { status: upstream.status, headers: outgoing });
    } catch (error) {
      return error instanceof RangeError
        ? json("That recording is too large. Please record a shorter take.", 413)
        : json("Unable to load practice. Please refresh in a moment.", 503);
    }
  };
}
