import { createHash } from "node:crypto";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

// The CMS can choose an attachment but cannot authorize new JavaScript on our origin.
// Only content reviewed and pinned with this deployment receives the request nonce.
export function prepareJourneyDocument(bytes, expected, nonce, account) {
  if (!nonce || !/^[a-z0-9+/=_-]+$/i.test(nonce) || digest(bytes) !== expected) {
    throw new Error("Journey document verification failed");
  }
  if (!account) throw new Error("Missing account");
  const scope = digest("journey-a0-01:" + account);
  return bytes.toString("utf8")
    .replace("<style>", '<style nonce="' + nonce + '">')
    .replace("<script>", '<script nonce="' + nonce + '">')
    .replaceAll("__ACCOUNT__", scope);
}

export async function loadJourneyDocument(url, expected, nonce, account) {
  if (!/^https:\/\/cdn\.sanity\.io\/files\/rdg57gpl\/production\/[a-f0-9]{40}\.txt$/.test(url)) {
    throw new Error("Missing Journey document");
  }
  const res = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error("Journey attachment unavailable");
  return prepareJourneyDocument(Buffer.from(await res.arrayBuffer()), expected, nonce, account);
}
