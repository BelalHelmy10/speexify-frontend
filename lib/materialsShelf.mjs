// lib/materialsShelf.mjs
//
// Turns the Sanity library tree (track > level > sub-level > unit > resource)
// into what the bookshelf shows: books on a shelf, each with parts, units and
// files that have short names. Shared by the Resources page and the classroom.
// Pure functions only, so all of it is covered by scripts/materialsShelf.test.mjs.

export const LEVELS = ["A0", "A1", "A2", "B1", "B2", "C1", "C2"];

// The kinds a teacher can filter by, in the order of the buttons.
export const FILE_TYPES = [
  "slides",
  "student",
  "workbook",
  "notes",
  "video",
  "test",
  "homework",
];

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

// Where each book stands, left to right. A book nobody listed here still gets
// a place, in "More books" at the end, so new material is never hidden.
const SERIES = [
  { id: "general", name: "Speexify General", match: /^English for Life/i, byBand: true },
  { id: "business", name: "Speexify Business", match: /^English for Work/i, byBand: true },
  { id: "english-file", name: "English File", match: /English File/i },
  { id: "speakout", name: "Speakout", match: /SpeakOut/i },
  { id: "business-result", name: "Business Result", match: /Business Result/i },
  { id: "business-partner", name: "Business Partner", match: /Business Partner/i },
  { id: "trial", name: "Trial kit", match: /Trial Session/i },
  { id: "extras", name: "Extras", match: /Miscellaneous/i },
  { id: "more", name: "More books", match: /.*/ },
];

const OWN_SERIES = new Set(["general", "business", "trial"]);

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

function fileType(resource, title, seriesId) {
  const kind = clean(resource.kind).toLowerCase();
  const text = `${(resource.tags || []).join("|")}|${title}`;

  if (kind === "slides") return "slides";
  if (/Photocopiable/i.test(title)) return "extra";
  if (OWN_SERIES.has(seriesId)) return /Homework/i.test(title) ? "homework" : "extra";
  if (/Teacher(?:'s)? Notes/i.test(text)) return "notes";
  if (kind === "video" || (resource.youtubeUrl && !resource.fileUrl)) return "video";
  if (kind === "quiz" || /\b(?:Tests?|Quiz)\b/i.test(text)) return "test";
  if (/Workbook|Practice File/i.test(`${text}|${kind}`)) return "workbook";
  if (seriesId === "extras" || seriesId === "more") return "extra";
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

function buildFile(resource, unit, unitNo, unitName, seriesId) {
  const title = clean(resource.title) || "Untitled resource";
  const type = fileType(resource, title, seriesId);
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
  } else if (type === "extra") {
    shown = capitalize(detail || title);
    named = true;
  } else if (type === "workbook" && seriesId === "business-result") {
    label = "practice";
  } else if (type === "video") {
    shown = detail;
    named = /video|vlog/i.test(detail);
  } else if (type === "test") {
    shown = detail;
    named = /test|quiz/i.test(detail);
  }
  if (named) shown = capitalize(shown);

  const own = OWN_SERIES.has(seriesId);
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

const shelfCache = new WeakMap();

/**
 * Build the shelf. The tree never changes while a page is open, so the result
 * is kept with it: opening the classroom picker again costs nothing.
 *
 * Returns { books, series, fileCount, places } where places maps a resource id
 * to { book, part, unit, file } (indexes).
 */
export function buildShelf(tracks) {
  if (!Array.isArray(tracks)) return { books: [], series: [], fileCount: 0, places: {} };
  const cached = shelfCache.get(tracks);
  if (cached) return cached;

  const byKey = new Map();
  let plannedBusiness = false;

  tracks.forEach((track) =>
    (track?.levels || []).forEach((level) =>
      (level?.subLevels || []).forEach((subLevel) =>
        (subLevel?.units || []).forEach((unit) => {
          const names = `${clean(unit.bookLevel?.book?.title) || clean(track.name)} ${clean(unit.bookLevel?.title)}`;
          const series = SERIES.find((item) => item.match.test(names));
          const resources = (unit.resources || []).filter((resource) => resource?._id);
          if (!resources.length) {
            if (series.id === "business") plannedBusiness = true;
            return;
          }

          const info = describeBook(series, unit, track, level, subLevel);
          let book = byKey.get(info.key);
          if (!book) {
            book = { ...info, series: series.id, seriesName: series.name, parts: [] };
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
            files.push(buildFile(resource, unit, no, rawName, series.id));
          });
          numberTwinNames(files);

          part.units.push({
            id: unit._id,
            slug: unit.slug || "",
            no,
            name: capitalize(rawName.replace(/ \/ BBC Vlogs$/i, " (unit opener)")),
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

  const seriesOrder = (id) => SERIES.findIndex((item) => item.id === id);
  const books = [...byKey.values()].sort(
    (a, b) => seriesOrder(a.series) - seriesOrder(b.series) || a.order - b.order
  );

  const places = {};
  let fileCount = 0;
  books.forEach((book, bookIndex) => {
    book.index = bookIndex;
    book.levels = [
      ...new Set(book.parts.map((part) => part.label.slice(0, 2)).filter((label) => LEVELS.includes(label))),
    ];
    book.types = new Set();
    book.unitCount = 0;
    book.fileCount = 0;
    book.parts.forEach((part, partIndex) =>
      part.units.forEach((unit, unitIndex) => {
        const number = unit.no ? `unit ${unit.no} ${Number(unit.no) || ""}` : "";
        unit.search = `${book.title} ${book.seriesName} ${book.name} ${book.code} ${part.label} ${number} ${unit.name} ${unit.group}`.toLowerCase();
        book.unitCount += 1;
        book.fileCount += unit.files.length;
        unit.files.forEach((file, fileIndex) => {
          book.types.add(file.type);
          places[file.id] = { book: bookIndex, part: partIndex, unit: unitIndex, file: fileIndex };
        });
        unit.twins.forEach(([id, fileIndex]) => {
          places[id] = { book: bookIndex, part: partIndex, unit: unitIndex, file: fileIndex };
        });
        delete unit.twins;
      })
    );
    fileCount += book.fileCount;
  });

  const shelf = {
    books,
    series: SERIES.filter((item) => books.some((book) => book.series === item.id)).map(({ id, name }) => ({ id, name })),
    fileCount,
    places,
    // Planned units without a single file yet: the shelf keeps its place free.
    planned: plannedBusiness && !books.some((book) => book.series === "business")
      ? { series: "general", name: "Speexify Business" }
      : null,
  };
  shelfCache.set(tracks, shelf);
  return shelf;
}

/** Everything at a place: { book, part, unit, file }, or null if it is gone. */
export function lookUp(shelf, place) {
  if (!place) return null;
  const book = shelf.books[place.book];
  const part = book?.parts[place.part];
  const unit = part?.units[place.unit];
  if (!unit) return null;
  return { book, part, unit, file: unit.files[place.file] || null };
}

/** Which books stay standing for the chosen level and type. */
export function matchingBooks(shelf, { level = "", type = "" } = {}) {
  return new Set(
    shelf.books
      .filter((book) => (!level || book.levels.includes(level)) && (!type || book.types.has(type)))
      .map((book) => book.index)
  );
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
 * best units come first. Returns { hits, books, total }, one hit per unit.
 */
export function searchShelf(shelf, query, { level = "", type = "" } = {}) {
  const words = clean(query).toLowerCase().split(/[^\p{L}\p{N}.+']+/u).filter(Boolean);
  const hits = [];
  const books = new Set();
  let total = 0;
  if (!words.length) return { hits, books, total };

  shelf.books.forEach((book) =>
    book.parts.forEach((part, partIndex) => {
      if (level && part.label.slice(0, 2) !== level) return;
      part.units.forEach((unit, unitIndex) => {
        const missing = words.filter((word) => !hasWord(unit.search, word));
        const files = [];
        unit.files.forEach((file, fileIndex) => {
          if (type && file.type !== type) return;
          if (missing.every((word) => hasWord(file.search, word))) files.push(fileIndex);
        });
        if (!files.length) return;

        const name = unit.name.toLowerCase();
        let score = OWN_SERIES.has(book.series) ? 0.6 : 0;
        words.forEach((word) => {
          if (hasWord(name, word)) score += 5;
          if (unit.no && (unit.no.toLowerCase() === word || Number(unit.no) === Number(word))) score += 6;
          if (book.code.toLowerCase() === word || part.label.toLowerCase() === word) score += 2;
        });
        hits.push({ book: book.index, part: partIndex, unit: unitIndex, files, score });
        books.add(book.index);
        total += files.length;
      });
    })
  );

  hits.sort((a, b) => b.score - a.score);
  return { hits, books, total };
}

/** The file to open first in a unit: the chosen type if there is one. */
export function firstFile(unit, type = "") {
  if (!type || !unit) return 0;
  return Math.max(0, unit.files.findIndex((file) => file.type === type));
}

/** Where a learner is: the last library file opened with them. */
export function lastPlace(shelf, usedResources) {
  const list = Array.isArray(usedResources) ? usedResources : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const entry = list[i];
    const id = typeof entry === "string" ? entry : entry?.id || entry?.resourceId;
    if (id && shelf.places[id]) return shelf.places[id];
  }
  return null;
}

function step(shelf, place, by) {
  const book = shelf.books[place.book];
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
  const next = shelf.books[place.book + by];
  if (!next || next.series !== book.series || !OWN_SERIES.has(book.series) || book.series === "trial") return null;
  const nextPart = by > 0 ? 0 : next.parts.length - 1;
  return { book: next.index, part: nextPart, unit: by > 0 ? 0 : next.parts[nextPart].units.length - 1 };
}

/**
 * The few files a teacher is most likely to want next with this learner:
 * the homework and lesson of the unit they are on, the next unit, and the
 * homework from last time. Each is { reason, place }.
 */
export function suggestFiles(shelf, place) {
  if (!lookUp(shelf, place)) return [];
  const pick = (at, types) => {
    const unit = at && lookUp(shelf, { ...at, file: 0 })?.unit;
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
    { reason: "next", place: pick(step(shelf, here, 1), lesson) },
    { reason: "last_homework", place: pick(step(shelf, here, -1), homework) },
  ].filter((item) => item.place);
}
