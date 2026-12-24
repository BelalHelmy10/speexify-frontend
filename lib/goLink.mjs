// A person's own link into a lesson (/go/<token>), from an email or WhatsApp:
// the click is saved on the server and they go on to Google Meet at once.

const TOKEN = /^(\d{1,10})-\d{1,10}-[A-Za-z0-9_-]{16}$/;
const MEET_CODE = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;
// WhatsApp, Gmail, search engines and mail scanners open links by themselves.
const NOT_A_PERSON = /bot\b|bot\/|crawl|spider|preview|facebookexternalhit|facebot|headless|imageproxy|scanner|safelinks|proofpoint|mimecast|barracuda|^(whatsapp|curl|wget|python|axios|node|go-http|okhttp|java)\b/i;

/** True when a person's browser is opening the page, not a program reading the link. */
export function openedByPerson(method, headers) {
  if (method !== "GET") return false;
  const agent = headers.get("user-agent") || "";
  if (!agent || NOT_A_PERSON.test(agent)) return false;
  // A browser loading the page ahead of a tap that may never come.
  if (/prefetch|preview|prerender/i.test(`${headers.get("sec-purpose") || ""} ${headers.get("purpose") || ""} ${headers.get("x-purpose") || ""}`)) return false;
  const mode = headers.get("sec-fetch-mode");
  // Every current browser says it is opening a page; only older iPhones and Macs don't.
  return mode ? mode === "navigate" : /iPhone|iPad|Macintosh/.test(agent) && /AppleWebKit/.test(agent) && !/Chrome\//.test(agent);
}

/**
 * Where to send them. `ask` asks the server and may fail or take too long;
 * the Google Meet code in the link then still gets them into the lesson.
 */
export async function goTarget({ token, code, ask }) {
  const lesson = TOKEN.exec(token || "")?.[1];
  if (!lesson) return "/dashboard";
  try {
    const { status, body } = await ask();
    if (status === 404) return "/dashboard";
    if (status === 200 && typeof body?.url === "string" && /^(https?:\/\/|\/(?!\/))/.test(body.url)) return body.url;
  } catch { /* The server didn't answer. */ }
  return MEET_CODE.test(code || "") ? `https://meet.google.com/${code}` : `/dashboard/sessions/${lesson}`;
}
