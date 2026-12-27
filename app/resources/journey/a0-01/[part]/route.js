import { requireResourceAccess } from "@/app/protected-access";
import { getServerApiJson } from "@/app/server-auth";
import { sanityClient } from "@/lib/sanity";
import { loadJourneyDocument, journeyMedia } from "@/lib/journeyDocument.mjs";
import digests from "@/lib/journeyA001.json";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

async function activity(part, request, scope) {
  const url = await sanityClient.fetch(
    '*[_type == "resource" && _id == $id && unit._ref == "unit-speexify-journey-a0-01"][0].interactiveFile.asset->url',
    { id: "resource-speexify-journey-a0-01-" + part },
    { cache: "no-store" }
  );
  return loadJourneyDocument(url, digests[part], request.headers.get("x-nonce"), scope);
}

export async function GET(request, { params }) {
  const { part } = await params;
  if (!Object.hasOwn(digests, part)) return new Response(null, { status: 404 });
  const pack = /^homework-([123])$/.exec(part)?.[1];
  const template = "journey-a0-01-" + pack;
  const query = new URL(request.url).searchParams;
  const id = query.get("mediaFor");
  if (id) {
    if (!pack || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return new Response(null, { status: 400 });
    try {
      const result = await getServerApiJson("homework/" + id);
      if (!result.ok || result.data?.homework?.templateId !== template) {
        return new Response(null, { status: 403, headers });
      }
      return Response.json(journeyMedia(await activity(part, request, id)), { headers });
    } catch {
      return new Response(null, { status: 503, headers });
    }
  }
  const { user, access } = await requireResourceAccess({
    nextPath: "/resources/journey/a0-01/" + part,
  });
  if (part === "coach-guide" && access.level !== "staff") {
    return new Response(null, { status: 403 });
  }
  try {
    let banner = "";
    if (pack) {
      let link = "/dashboard/homework";
      let label = "My homework";
      if (access.level === "learner") {
        const result = await getServerApiJson("homework", { timeoutMs: 5000 }).catch(() => null);
        const matches = (result?.data?.assignments || []).filter((a) => a.templateId === template);
        const open = matches.filter((a) => ["ASSIGNED","IN_PROGRESS"].includes(a.status));
        const item = open[0] || matches[0];
        if (item && open.length <= 1 && /^[A-Za-z0-9_-]+$/.test(item.id)) {
          link += "/" + item.id;
          if (open.length && !query.has("practice")) {
            return new Response(null, { status: 307, headers: { ...headers, Location: link } });
          }
          label = open.length ? "Open assignment" : "View submission and feedback";
        }
      }
      banner = '<aside style="padding:12px 5%;background:#e7f3f1;text-align:center;font-size:16px">Practice only. To submit to a coach, open an assigned copy. &nbsp; <a style="text-decoration:underline" href="' + link + '">' + label + '</a></aside>';
    }
    let body = await activity(part, request, user.id ?? user._id);
    if (pack) body = body.replace("<body>", "<body>" + banner);
    if (part === "coach-guide") {
      body = body.replace("Open the homework in Chrome.", "Assign each Journey set from the session. Open it in Homework.")
        .replace("The final report contains recordings and self-checks. It stays on the learner’s device until they choose to share it. They can save one audio file instead, or demonstrate the task in class. “Ask my coach” adds a flag to the report. No notification goes out.",
          "Open submitted work in Homework. Play each reply and check help requests. Save draft comments, then mark reviewed to share feedback. Practice copies stay on the device.");
    }
    return new Response(body, { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
  } catch {
    return new Response("This activity is temporarily unavailable. Please reopen it from Resources.", {
      status: 503, headers,
    });
  }
}
