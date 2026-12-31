// lib/materialsLibrary.mjs
//
// Turns the Sanity tree (track > level > sub-level > unit > resource) into the
// steps a teacher picks through: series > level > part > unit > files, all with
// short names. The publishers' books share one row, "Coursebooks", that opens
// the list of books first. Shared by the Resources page and the classroom picker.
// Pure functions only, covered by scripts/materialsLibrary.test.mjs.

// Words that find a type in the search box, in both languages.
const TYPE_WORDS = {
  slides: "lesson slides slide شرائح عرض",
  student: "student book pages كتاب الطالب",
  workbook: "workbook practice file exercises كتاب التمارين تمارين",
  notes: "teacher notes teacher's دليل المعلم ملاحظات",
  video: "video videos فيديو",
  test: "test tests quiz exam اختبار",
  homework: "homework واجب",
  extra: "extra worksheet photocopiable ورقة عمل",
};

// Speexify's own courses come first in the list, straight from the CMS: every
// course named "Speexify …" (or with a code like "speexify-…") is a series of
// its own, with the name and the order it has there. A new course needs no
// change here. The trial kit has no levels, so it keeps its place below.
function ownSeries(track) {
  const slug = (value) => clean(value).toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const own = [track?.code, track?.name].map(slug).find((value) => /^speexify-./.test(value));
  const id = own?.replace(/^speexify-/, "");
  if (!id || /^trial\b/.test(id)) return null;
  return { id, name: clean(track.name) || clean(track.code), own: true, byBand: true };
}

// The publishers' books, together behind one row. Each keeps its own name.
const COURSEBOOKS = { id: "coursebooks", name: "Coursebooks" };

// What teachers make with the lesson maker (lib/coachLessons.mjs).
const COACHES = { id: "coaches", name: "Made by coaches", match: /^Made by coaches\b/ };

// The series after them, top to bottom. A book nobody listed here still gets a
// place, in "More books" at the end, so new material is never hidden.
const SERIES = [
  COACHES,
  { id: "english-file", name: "English File", match: /English File/i, group: COURSEBOOKS },
  { id: "speakout", name: "Speakout", match: /SpeakOut/i, group: COURSEBOOKS },
  { id: "business-result", name: "Business Result", match: /Business Result/i, group: COURSEBOOKS },
  { id: "business-partner", name: "Business Partner", match: /Business Partner/i, group: COURSEBOOKS },
  { id: "trial", name: "Trial kit", match: /Trial Session/i, own: true },
  { id: "extras", name: "Extras", match: /Miscellaneous/i },
  { id: "more", name: "More books", match: /.*/ },
];

const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);
const trimMarks = (value) =>
  value.replace(/^[\s:,·-]+|[\s:,·-]+$/g, "").replace(/^\(([^()]*)\)$/, "$1");

function bandOf(title) {
  return (clean(title).match(/\b[ABC][012](?:\.[12])?/) || [""])[0];
}

function numberedOrder(title) {
  const match = clean(title).match(/^(\d+)/);
  return match ? Number(match[1]) : 0;
}

// "PDF", "PPTX", "YouTube": shown when there is nothing better to say.
function formatOf(resource) {
  if (resource.googleSlidesUrl) return "Google Slides";
  if (resource.youtubeUrl) return "YouTube";
  const extension = clean(resource.fileName).match(/\.([a-z0-9]{2,4})$/i);
  return extension ? extension[1].toUpperCase() : "";
}

function countRecordings(resource) {
  const tracks = (resource.audioTracks || []).filter((track) => track?.url);
  return tracks.length || (resource.audioUrl ? 1 : 0);
}

// "Unit 3 · My Story", "3A Could you pass…" → the number and the name apart.
function splitUnitTitle(unit) {
  const title = clean(unit.title) || "Untitled unit";
  const named = title.match(/^Unit\s+(\d+)\s*[·—–:-]\s*(.+)$/i);
  if (named) return { no: named[1], name: named[2] };
  const lettered = title.match(/^(\d+[A-D])\s+(.+)$/);
  if (lettered) return { no: lettered[1], name: lettered[2] };
  return { no: "", name: title };
}

function fileType(resource, title, series) {
  const kind = clean(resource.kind).toLowerCase();
  const text = `${(resource.tags || []).join("|")}|${title}`;

  if (kind === "slides") return "slides";
  if (/Photocopiable/i.test(title)) return "extra";
  if (series.own) return /Homework/i.test(title) ? "homework" : "extra";
  if (/Teacher(?:'s)? Notes/i.test(text)) return "notes";
  if (kind === "video" || (resource.youtubeUrl && !resource.fileUrl)) return "video";
  if (kind === "quiz" || /\b(?:Tests?|Quiz)\b/i.test(text)) return "test";
  if (/Workbook|Practice File/i.test(`${text}|${kind}`)) return "workbook";
  if (series.id === "extras" || series.id === "more") return "extra";
  return "student";
}

// The library repeats the book and the unit in every file title. What is left
// after taking those out is the part that tells two files apart.
function fileDetail(title, unitTitle, unitNo, unitName) {
  let rest = title
    .replace(
      /^(?:Pearson (?:SpeakOut|Business Partner) (?:C1-C2|[A-C]\d\+?)|Oxford (?:English File|Business Result)(?: -)? (?:Beginner|Starter|Elementary|Pre[- ]Intermediate|Intermediate Plus|Intermediate|Upper[- ]Intermediate|Advanced Plus|Advanced)) - /i,
      ""
    )
    .replace(/^(?:Student Book|Workbook|Teacher Notes|BBC Vlogs|Video)\s*-?\s*/i, "")
    .replace(/\(Practice File\)/i, "")
    .replace(/ · (?:Slides|Homework|Lesson Slides)$/i, "")
    .replace(unitTitle, "")
    .replace(unitName, "");
  if (unitNo) rest = clean(rest).replace(new RegExp(`^${escapeRegExp(unitNo)}\\b`), "");
  rest = clean(rest)
    .replace(/^(?:Unit \d+)?( Lesson \d+)?\s*[-:]?\s*/i, (_all, lesson) =>
      lesson ? `${lesson.trim()}, ` : ""
    )
    .replace(/\b(?:Workbook|Homework)\b/gi, "");
  rest = trimMarks(clean(rest));
  return /^(?:Unit )?\d+$/i.test(rest) ? "" : rest;
}

function buildFile(resource, unit, unitNo, unitName, series) {
  if (series.id === COACHES.id) {
    return {
      id: resource._id, type: resource.part || "slides", label: resource.part || "slides", detail: "", named: false, number: 0,
      pages: "", recordings: 0, format: "", note: "", title: unitName, resource, search: `${unitName} ${TYPE_WORDS[resource.part] || ""}`.toLowerCase(),
    };
  }
  const title = clean(resource.title) || "Untitled resource";
  const type = fileType(resource, title, series);
  const detail = fileDetail(title, clean(unit.title), unitNo, unitName);
  const description = clean(resource.description);
  const pages = description.match(/\bpages? (\d+(?:\s*[-–]\s*\d+)?)/i);

  // `label` names the kind of file, `detail` tells it apart from the others.
  // With `named`, the detail already says what it is ("BBC Vlogs", "Quick Quiz 1B").
  let label = type;
  let shown = "";
  let named = false;
  if (/^Photocopiable/i.test(detail)) {
    label = "worksheet";
    shown = detail
      .replace(/^Photocopiables?\s*-?\s*/i, "")
      .replace(/^\d[A-D]\s*/, "")
      .replace(/\bVocab\b/i, "vocabulary")
      .toLowerCase();
  } else if (type === "homework" && /^Homework \d/i.test(title)) {
    // A Journey unit has several homework sets, each with its own name.
    shown = title;
    named = true;
  } else if (type === "extra") {
    shown = capitalize(detail || title);
    named = true;
  } else if (type === "workbook" && series.id === "business-result") {
    label = "practice";
  } else if (type === "video") {
    // "Lesson 3, Video 6.3.2" is the second video of lesson 3.
    shown = detail.replace(/^(Lesson \d+), Video [\d.]*?(\d+)$/, "$1 video $2");
    named = /video|vlog/i.test(detail);
  } else if (type === "test") {
    shown = detail;
    named = /test|quiz/i.test(detail);
  }
  if (named) shown = capitalize(shown);

  const own = Boolean(series.own);
  return {
    id: resource._id,
    type,
    label,
    detail: shown,
    named,
    number: 0,
    pages: !own && pages ? pages[1].replace(/\s*[-–]\s*/, "–") : "",
    recordings: countRecordings(resource),
    format: formatOf(resource),
    // Course books repeat the title as a description; ours say what it is for.
    note: own ? description : "",
    title,
    resource,
    search: `${title} ${description} ${TYPE_WORDS[type]} ${shown}`.toLowerCase(),
  };
}

// Two different files can come out with the same name ("Video 2" in two parts).
// Number them, so the teacher can tell which one was opened.
function numberTwinNames(files) {
  const groups = new Map();
  files.forEach((file) => {
    const name = `${file.label}|${file.detail}|${file.pages}`;
    groups.set(name, [...(groups.get(name) || []), file]);
  });
  groups.forEach((group) => {
    if (group.length < 2) return;
    group.forEach((file, index) => {
      file.number = index + 1;
    });
  });
}

function describeBook(series, unit, track, level, subLevel) {
  const bookTitle = clean(unit.bookLevel?.book?.title) || clean(track.name);
  const editionTitle = clean(unit.bookLevel?.title) || bookTitle;
  const band = bandOf(subLevel.title) || bandOf(subLevel.code) || bandOf(level.name);

  if (series.byBand) {
    const name = clean(subLevel.title).split("·").pop().trim();
    return { key: `${series.id}:${band || subLevel._id}`, code: band, name, title: `${series.name} ${band}`.trim(), order: 0, part: band };
  }
  if (series.id === "trial") {
    return {
      key: "trial",
      code: "",
      name: "Trial session kit",
      title: "Trial session kit",
      order: 0,
      part: clean(subLevel.title).split("·")[0].trim(),
    };
  }
  if (series.id === COACHES.id) {
    return { key: subLevel._id, code: "", name: clean(subLevel.title), title: clean(subLevel.title), order: 0, part: "" };
  }
  if (series.id === "extras") {
    return { key: "extras", code: "", name: "Extras", title: "Extras", order: 0, part: "" };
  }

  const name = editionTitle
    .replace(/^\d+\.\s*/, "")
    .replace(/^(?:Oxford|Pearson)\s+/i, "")
    .replace(/^(?:English File|Business Result)\s*-\s*/i, "")
    .replace(/SpeakOut/i, "Speakout");
  const ownCode = (name.match(/\b[ABC]\d(?:-C2)?\+?/) || [""])[0];
  const needsSeries = series.id === "english-file" || series.id === "business-result";
  return {
    key: `${series.id}:${editionTitle}`,
    code: ownCode || band.slice(0, 2),
    name,
    title: needsSeries ? `${series.name} ${name}` : name,
    order: numberedOrder(editionTitle),
    part: band,
  };
}

// Speakout starts every unit with a page for its video diary.
const OPENER = / \/ BBC Vlogs$/i;

// What the lesson is about, in the words of the first file that says so.
function aboutUnit(files) {
  const note = files.find((file) => file.note.length > 60)?.note || "";
  return clean(note.replace(/\s*\([^)]*\)/g, ""));
}

const libraryCache = new WeakMap();

/**
 * Sort the library. The tree never changes while a page is open, so the result
 * is kept with it: opening the classroom picker again costs nothing.
 *
 * Returns { books, series, places }. A series that shares its row with others
 * carries that row as its group: { id, name }. places maps a resource id to
 * { book, part, unit, file } (indexes).
 */
export function buildLibrary(tracks) {
  if (!Array.isArray(tracks)) return { books: [], series: [], places: {} };
  const cached = libraryCache.get(tracks);
  if (cached) return cached;

  const byKey = new Map();
  // Tracks arrive in CMS order, so Speexify's courses keep that order here.
  const ownByTrack = new Map(tracks.map((track) => [track, ownSeries(track)]).filter(([, series]) => series));
  const allSeries = [...ownByTrack.values(), ...SERIES];

  tracks.forEach((track) =>
    (track?.levels || []).forEach((level) =>
      (level?.subLevels || []).forEach((subLevel) =>
        (subLevel?.units || []).forEach((unit) => {
          const names = `${clean(unit.bookLevel?.book?.title) || clean(track.name)} ${clean(unit.bookLevel?.title)}`;
          const series = ownByTrack.get(track) || SERIES.find((item) => item.match.test(names));
          const resources = (unit.resources || []).filter((resource) => resource?._id);
          // Planned units without a single file yet have nothing to pick.
          if (!resources.length) return;

          const info = describeBook(series, unit, track, level, subLevel);
          let book = byKey.get(info.key);
          if (!book) {
            book = { ...info, series: series.id, seriesName: series.name, own: Boolean(series.own), parts: [] };
            delete book.part;
            byKey.set(info.key, book);
          }
          let part = book.parts.find((item) => item.label === info.part);
          if (!part) {
            part = { label: info.part, units: [] };
            book.parts.push(part);
          }

          const { no, name: rawName } = splitUnitTitle(unit);
          const summary = clean(unit.summary);
          const files = [];
          const seen = new Map();
          const twins = [];
          resources.forEach((resource) => {
            // The same file uploaded twice shows once; both ids still lead to it.
            const twin = `${clean(resource.title)}|${resource.fileName || resource.fileUrl || resource._id}`;
            if (seen.has(twin)) {
              twins.push([resource._id, seen.get(twin)]);
              return;
            }
            seen.set(twin, files.length);
            files.push(buildFile(resource, unit, no, rawName, series));
          });
          numberTwinNames(files);

          part.units.push({
            id: unit._id,
            slug: unit.slug || "",
            no,
            name: capitalize(rawName.replace(OPENER, "")),
            opener: OPENER.test(rawName),
            about: series.id === COACHES.id ? summary : aboutUnit(files),
            ...(series.id === COACHES.id ? { coach: { level: unit.level || "", mine: Boolean(unit.mine), sharing: unit.sharing, ...(unit.empty ? { empty: true } : {}) } } : {}),
            // "File 3. Reading…" → the chapter this lesson belongs to.
            group: /^(?:File|Unit) \d+/i.test(summary)
              ? summary.split(". ")[0].replace(/\.$/, "").replace(/: ([a-z])/, (_all, letter) => `: ${letter.toUpperCase()}`)
              : "",
            files,
            twins,
          });
        })
      )
    )
  );

  const seriesOrder = (id) => allSeries.findIndex((item) => item.id === id);
  const books = [...byKey.values()].sort(
    (a, b) => seriesOrder(a.series) - seriesOrder(b.series) || a.order - b.order
  );

  const places = {};
  books.forEach((book, bookIndex) => {
    book.index = bookIndex;
    book.parts.forEach((part, partIndex) =>
      part.units.forEach((unit, unitIndex) => {
        const number = unit.no ? `unit ${unit.no} ${Number(unit.no) || ""}` : "";
        unit.search = `${book.title} ${book.seriesName} ${book.name} ${book.code} ${part.label} ${number} ${unit.name} ${unit.group}`.toLowerCase();
        unit.files.forEach((file, fileIndex) => {
          places[file.id] = { book: bookIndex, part: partIndex, unit: unitIndex, file: fileIndex };
        });
        unit.twins.forEach(([id, fileIndex]) => {
          places[id] = { book: bookIndex, part: partIndex, unit: unitIndex, file: fileIndex };
        });
        delete unit.twins;
      })
    );
  });

  const library = {
    books,
    series: allSeries.filter((item) => books.some((book) => book.series === item.id)).map(({ id, name, group }) => (
      group ? { id, name, group } : { id, name }
    )),
    places,
  };
  libraryCache.set(tracks, library);
  return library;
}

/** Everything at a place: { book, part, unit, file }, or null if it is gone. */
export function lookUp(library, place) {
  if (!place) return null;
  const book = library.books[place.book];
  const part = book?.parts[place.part];
  const unit = part?.units[place.unit];
  if (!unit) return null;
  return { book, part, unit, file: unit.files[place.file] || null };
}

const LETTER = /[\p{L}\p{N}]/u;

// True when a word in the text starts with these letters.
function hasWord(text, word) {
  let at = text.indexOf(word);
  while (at >= 0) {
    if (at === 0 || !LETTER.test(text[at - 1])) return true;
    at = text.indexOf(word, at + 1);
  }
  return false;
}

/**
 * Search book, unit and file names. Every word has to match somewhere; the
 * best units come first. Each hit is { book, part, unit, files, score }, where
 * files are the indexes of the files that match.
 */
export function searchLibrary(library, query) {
  const words = clean(query).toLowerCase().split(/[^\p{L}\p{N}.+']+/u).filter(Boolean);
  const hits = [];
  if (!words.length) return hits;

  library.books.forEach((book) =>
    book.parts.forEach((part, partIndex) => {
      part.units.forEach((unit, unitIndex) => {
        const missing = words.filter((word) => !hasWord(unit.search, word));
        const files = [];
        unit.files.forEach((file, fileIndex) => {
          if (missing.every((word) => hasWord(file.search, word))) files.push(fileIndex);
        });
        if (!files.length) return;

        const name = unit.name.toLowerCase();
        let score = book.own ? 0.6 : 0;
        words.forEach((word) => {
          if (hasWord(name, word)) score += 5;
          if (unit.no && (unit.no.toLowerCase() === word || Number(unit.no) === Number(word))) score += 6;
          if (book.code.toLowerCase() === word || part.label.toLowerCase() === word) score += 2;
        });
        hits.push({ book: book.index, part: partIndex, unit: unitIndex, files, score });
      });
    })
  );

  return hits.sort((a, b) => b.score - a.score);
}

/** Where a learner is: the last library file opened with them. */
export function lastPlace(library, usedResources) {
  const list = Array.isArray(usedResources) ? usedResources : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const entry = list[i];
    const id = typeof entry === "string" ? entry : entry?.id || entry?.resourceId;
    if (id && library.places[id]) return library.places[id];
  }
  return null;
}

/** The unit after (or before) this one, on into the next Speexify book. */
export function stepPlace(library, place, by) {
  const book = library.books[place.book];
  let part = place.part;
  let unit = place.unit + by;
  if (unit < 0 && part > 0) {
    part -= 1;
    unit = book.parts[part].units.length - 1;
  } else if (unit >= book.parts[part].units.length && part < book.parts.length - 1) {
    part += 1;
    unit = 0;
  }
  // Speexify books hold one band each: after the last unit comes the next book.
  if (book.parts[part]?.units[unit]) return { book: place.book, part, unit };
  const next = library.books[place.book + by];
  if (!next || next.series !== book.series || !book.own || book.series === "trial") return null;
  const nextPart = by > 0 ? 0 : next.parts.length - 1;
  return { book: next.index, part: nextPart, unit: by > 0 ? 0 : next.parts[nextPart].units.length - 1 };
}

/**
 * The few files a teacher is most likely to want next with this learner:
 * the homework and lesson of the unit they are on, the next unit, and the
 * homework from last time. Each is { reason, place }.
 */
export function suggestFiles(library, place) {
  if (!lookUp(library, place)) return [];
  const pick = (at, types) => {
    const unit = at && lookUp(library, { ...at, file: 0 })?.unit;
    if (!unit) return null;
    for (const type of types) {
      const file = unit.files.findIndex((item) => item.type === type);
      if (file >= 0) return { ...at, file };
    }
    return null;
  };
  const lesson = ["slides", "student"];
  const homework = ["homework", "workbook"];
  const here = { book: place.book, part: place.part, unit: place.unit };

  return [
    { reason: "homework", place: pick(here, homework) },
    { reason: "lesson", place: pick(here, lesson) },
    { reason: "next", place: pick(stepPlace(library, here, 1), lesson) },
    { reason: "last_homework", place: pick(stepPlace(library, here, -1), homework) },
  ].filter((item) => item.place);
}

// ── The steps, left to right ────────────────────────────────────────────────
// A path is what has been picked so far: { group, series, book, part, unit, file }.
// Only a series that shares its row has a group.
const STEPS = ["group", "series", "book", "part", "unit"];

// The row a series sits behind, ready to go into a path.
function groupOf(library, seriesId) {
  const group = library.series.find((series) => series.id === seriesId)?.group;
  return group ? { group: group.id } : {};
}

/** Take every step that offers only one choice, up to the unit. */
export function fillPath(library, path) {
  const next = { ...path, ...groupOf(library, path.series) };
  const books = library.books.filter((book) => book.series === next.series);
  if (next.book == null && books.length === 1) next.book = books[0].index;
  const parts = library.books[next.book]?.parts || [];
  if (next.part == null && parts.length === 1) next.part = 0;
  const units = parts[next.part]?.units || [];
  if (next.unit == null && units.length === 1) next.unit = 0;
  return next;
}

/** The path that leads to a place. */
export function pathTo(library, place) {
  const { series } = library.books[place.book];
  return { ...groupOf(library, series), series, book: place.book, part: place.part, unit: place.unit, file: place.file };
}

/** One real step back; steps that were taken for the teacher don't count. */
export function stepBack(library, path) {
  const picked = STEPS.filter((name) => path[name] != null);
  while (picked.length > 1) {
    const dropped = picked.pop();
    const back = fillPath(library, Object.fromEntries(picked.map((name) => [name, path[name]])));
    if (back[dropped] == null) return back;
  }
  return {};
}

/** The same unit, whichever file. */
export const samePlace = (a, b) =>
  Boolean(a && b) && a.book === b.book && a.part === b.part && a.unit === b.unit;
