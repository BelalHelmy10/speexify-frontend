// app/resources/page.js
import { withoutCoachGuides } from "@/lib/coachGuides.mjs";
import { createKeptCopy } from "@/lib/keptCopy.mjs";
import { fetchSanity } from "@/lib/sanity";
import nextDynamic from "next/dynamic";
import ResourcesLoading from "./loading";
import ResourcesUnavailableState from "./ResourcesUnavailableState";
import { getDictionary, t } from "@/app/i18n";
import { requireResourceAccess } from "@/app/protected-access";
import { getServerApiJson } from "@/app/server-auth";
import { withCoachLessons } from "@/lib/coachLessons.mjs";

export const dynamic = "force-dynamic";

const ResourcesPicker = nextDynamic(() => import("./ResourcesPicker"), {
  loading: ResourcesLoading,
});

/**
 * Sanity query for the Resources picker.
 *
 * Shape:
 * Track
 *   ├─ books[]
 *   └─ levels[]
 *        └─ subLevels[]
 *             └─ units[]
 *                  ├─ bookLevel -> book
 *                  └─ resources[]
 *
 * This is the shape that buildLibrary() and ResourcesPicker expect.
 */
const RESOURCES_PICKER_QUERY = `
*[_type == "track"] | order(order asc) {
  _id,
  name,
  code,
  order,

  // Books directly under this track
  "books": *[_type == "book" && references(^._id)] | order(order asc) {
    _id,
    title,
    code,
    order
  },

  // CEFR levels / main levels for this track
  "levels": *[_type == "level" && references(^._id)] | order(order asc) {
    _id,
    name,
    code,
    order,

    // Sub-levels (e.g. A1.1, B1.2, etc.)
    "subLevels": *[_type == "subLevel" && references(^._id)] | order(order asc) {
      _id,
      title,
      code,
      order,

      // Units under each sub-level
      "units": *[_type == "unit" && references(^._id)] | order(order asc) {
        _id,
        title,
        "slug": slug.current,
        order,
        summary,

        // Link back to the book + book level for this unit
        "bookLevel": bookLevel->{
          _id,
          title,
          code,
          order,
          "book": book->{
            _id,
            title,
            code,
            order
          }
        },

        // All resources attached to this unit
        "resources": *[_type == "resource" && references(^._id)] | order(order asc) {
          _id,
          title,
          description,
          kind,
          cecrLevel,
          tags,
          sourceType,
          "fileUrl": file.asset->url,
          "fileName": file.asset->originalFilename,
          "audioUrl": audio.asset->url,
          "audioTracks": audioTracks[]{
            label,
            "url": file.asset->url
          },
          externalUrl,
          googleSlidesUrl,
          youtubeUrl
        }
      }
    }
  }
}
`;

// The library is too large for Next.js's own data cache (2 MB per entry), and
// fetching it on every visit kept people waiting for seconds.
const getLibrary = createKeptCopy({
  load: () =>
    fetchSanity(RESOURCES_PICKER_QUERY, {}, {
      queryName: "resources.picker",
      validate: (value) => {
        if (!Array.isArray(value)) {
          const error = new Error("Sanity returned an invalid resources tree");
          error.code = "SANITY_INVALID_PAYLOAD";
          throw error;
        }
      },
    }),
  freshMs: 60 * 1000,
  maxStaleMs: 60 * 60 * 1000,
  store: (globalThis.__speexifyResourcesLibrary ||= {}),
});

async function getResourcesTree() {
  try {
    return { tracks: await getLibrary(), unavailable: false };
  } catch {
    // Keep the page shell available and let the client retry the data request.
    return { tracks: [], unavailable: true };
  }
}

/** The lessons teachers made, or null when they can't be loaded. The library opens either way. */
async function getCoachLessons() {
  const result = await getServerApiJson("lesson-maker/library", { timeoutMs: 2500 }).catch(() => null);
  return result?.ok ? result.data?.lessons || [] : null;
}

// locale comes from the wrapper (normal = "en", /ar = "ar")
export default async function ResourcesPage({ locale = "en" }) {
  const { access } = await requireResourceAccess({
    locale,
    nextPath: locale === "ar" ? "/ar/resources" : "/resources",
  });
  const staff = access.level === "staff";
  const [{ tracks, unavailable }, lessons] = await Promise.all([getResourcesTree(), staff ? getCoachLessons() : []]);
  const dict = getDictionary(locale, "resources");

  const state = lessons ? "none" : "failed";
  const noLessons = { title: t(dict, `pick_coach_${state}`), about: t(dict, `pick_coach_${state}_about`) };

  if (!unavailable && tracks.length > 0) {
    return (
      <div className="spx-resources-page spx-resources-page--tree">
        <ResourcesPicker tracks={staff ? withCoachLessons(tracks, lessons, noLessons) : withoutCoachGuides(tracks)} locale={locale} access={access} />
      </div>
    );
  }

  return (
    <div className="spx-resources-page">
      <div className="spx-resources-page__inner">
        <h1 className="spx-resources-page__title">{t(dict, "resources_page_title")}</h1>
        {unavailable ? (
          <ResourcesUnavailableState
            title={t(dict, "resources_load_error")}
            body={t(dict, "resources_load_error_body")}
            retryLabel={t(dict, "resources_retry")}
          />
        ) : (
          <p className="spx-resources-empty">{t(dict, "empty_state")}</p>
        )}
      </div>
    </div>
  );
}
