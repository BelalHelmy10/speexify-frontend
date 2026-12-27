import { requireResourceAccess } from "@/app/protected-access";
import { sanityClient } from "@/lib/sanity";
import { loadJourneyDocument } from "@/lib/journeyDocument.mjs";
import digests from "@/lib/journeyA001.json";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const { part } = await params;
  if (!Object.hasOwn(digests, part)) return new Response(null, { status: 404 });
  const { user, access } = await requireResourceAccess({
    nextPath: "/resources/journey/a0-01/" + part,
  });
  if (part === "coach-guide" && access.level !== "staff") {
    return new Response(null, { status: 403 });
  }
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
  try {
    const url = await sanityClient.fetch(
      '*[_type == "resource" && _id == $id && unit._ref == "unit-speexify-journey-a0-01"][0].interactiveFile.asset->url',
      { id: "resource-speexify-journey-a0-01-" + part },
      { cache: "no-store" }
    );
    const body = await loadJourneyDocument(
      url, digests[part], request.headers.get("x-nonce"), user.id ?? user._id
    );
    return new Response(body, {
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    });
  } catch {
    return new Response("This activity is temporarily unavailable. Please reopen it from Resources.", {
      status: 503, headers,
    });
  }
}
