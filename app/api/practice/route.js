import { createPronunciationProxy } from "@/lib/pronunciationProxy.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const handle = createPronunciationProxy();
export const GET = handle;
export const POST = handle;
export const DELETE = handle;
