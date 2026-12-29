import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLibrary,
  fillPath,
  lastPlace,
  lookUp,
  pathTo,
  samePlace,
  searchLibrary,
  stepBack,
  suggestFiles,
} from "../lib/materialsLibrary.mjs";
import { findPlace, firstName, lessonsWith, upcomingLearners } from "../lib/learnerPlaces.mjs";
import { lessonMoment } from "../lib/lessonMoment.mjs";
import { isSaved, savedFor, toggleSaved } from "../lib/savedFiles.mjs";

let nextId = 0;
const file = (title, extra = {}) => ({ _id: `r${(nextId += 1)}`, title, fileName: `${title}.pdf`, ...extra });
const unit = (title, bookLevel, resources, extra = {}) => ({
  _id: `u${(nextId += 1)}`,
  title,
  slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  bookLevel,
  resources,
  ...extra,
});
const level = (name, subLevels) => ({ _id: name, name, subLevels });
const subLevel = (title, units) => ({ _id: `s-${title}`, title, units });

function makeTracks() {
  nextId = 0;
  const general = (title) => ({ title, book: { title: "English for Life" } });
  const englishFile = { title: "1. Oxford English File - Beginner", book: { title: "1. Oxford English File" } };
  const speakout = { title: "3. Pearson SpeakOut A2+", book: { title: "2. Pearson SpeakOut" } };
  const speexifyUnit = (band, no, name) =>
    unit(`Unit ${no} · ${name}`, general(`${band} · Independent`), [
      file(`Unit ${no} · ${name} · Slides`, { kind: "slides", description: `Talk about ${name}.`, audioTracks: [{ url: "a" }, { url: "b" }] }),
      file(`Unit ${no} · ${name} · Homework`, { kind: "worksheet" }),
    ]);

  return [
    {
      _id: "general",
      name: "Speexify General",
      levels: [
        level("B1 · Independent", [
          subLevel("B1.1 · Independent I", [speexifyUnit("B1.1", "01", "My Story"), speexifyUnit("B1.1", "02", "Travel Basics")]),
          subLevel("B1.2 · Independent II", [speexifyUnit("B1.2", "01", "Saying No")]),
        ]),
      ],
    },
    {
      _id: "work",
      name: "Speexify Business",
      levels: [level("B1", [subLevel("B1.1 · Independent I", [unit("Unit 01 · Meetings", { title: "B1.1", book: { title: "English for Work" } }, [])])])],
    },
    {
      _id: "english",
      name: "General English",
      levels: [
        level("1. A1 – Beginner", [
          subLevel("A1.1 - General", [
            unit("1A Nice to meet you", englishFile, [
              file("Oxford English File Beginner - Student Book - 1A Nice to meet you", { description: "Pages 7-8 of the book", audioUrl: "a" }),
              file("Oxford English File Beginner - Workbook - 1A Nice to meet you", { description: "Pages 4-5" }),
              file("Oxford English File Beginner - 1A Video 2", { kind: "video", fileName: "a.mp4" }),
              file("Oxford English File Beginner - 1A Video 2", { kind: "video", fileName: "b.mp4" }),
            ], { summary: "File 1. Greetings" }),
          ]),
          subLevel("A1.2 - General", [unit("7A Travel plans", englishFile, [file("Oxford English File Beginner - Student Book - 7A Travel plans")])]),
        ]),
        level("2. A2", [
          subLevel("A2.2 - General", [
            unit("1B Nice job", speakout, [
              file("Pearson SpeakOut A2+ - Student Book - 1B Nice job"),
              file("Pearson SpeakOut A2+ - Teacher Notes - 1B Nice job"),
              file("Pearson SpeakOut A2+ - Quick Quiz 1B", { fileName: "quiz.pdf" }),
              file("Pearson SpeakOut A2+ - Quick Quiz 1B", { fileName: "quiz.pdf" }),
              file("Pearson SpeakOut A2+ - Photocopiable - 1B Vocab"),
            ], { summary: "Unit 1: work and life. Jobs" }),
          ]),
        ]),
      ],
    },
    {
      _id: "new",
      name: "A Brand New Course",
      levels: [level("C1", [subLevel("C1.1", [unit("Opening", { title: "New Book", book: { title: "New Book" } }, [file("Opening pages")])])])],
    },
  ];
}

const names = (library, place) => {
  const { unit: at, file: it } = lookUp(library, place);
  return `${at.no} ${it.label}`.trim();
};

test("every file has a place in the library, in series order", () => {
  const tracks = makeTracks();
  const library = buildLibrary(tracks);
  assert.deepEqual(library.books.map((book) => `${book.series} ${book.code}`), [
    "general B1.1", "general B1.2", "english-file A1", "speakout A2+", "more C1",
  ]);
  const ids = tracks.flatMap((track) => track.levels.flatMap((l) => l.subLevels.flatMap((s) => s.units.flatMap((u) => u.resources.map((r) => r._id)))));
  ids.forEach((id) => assert.ok(library.places[id], `${id} is lost`));
  assert.equal(buildLibrary(tracks), library, "the same library is only built once");
});

test("a book nobody listed still gets a place", () => {
  const book = buildLibrary(makeTracks()).books.at(-1);
  assert.equal(book.name, "New Book");
  assert.equal(book.seriesName, "More books");
});

test("Speexify Business shows up once it has files", () => {
  assert.ok(!buildLibrary(makeTracks()).series.some((series) => series.id === "business"));
  const ready = makeTracks();
  ready[1].levels[0].subLevels[0].units[0].resources = [file("Unit 01 · Meetings · Slides", { kind: "slides" })];
  const library = buildLibrary(ready);
  assert.deepEqual(library.series.slice(0, 2).map((series) => series.name), ["Speexify General", "Speexify Business"]);
  assert.ok(library.books.some((book) => book.title === "Speexify Business B1.1"));
});

test("Speexify Journey has its own place, under Speexify General", () => {
  const tracks = makeTracks();
  const journey = { title: "A0 · First steps", book: { title: "Speexify Journey" } };
  tracks.push({
    _id: "journey",
    name: "Speexify Journey",
    levels: [level("A0 · First steps", [subLevel("A0 · First steps", [unit("Unit 01 · Nice to meet you", journey, [
      file("Lesson · Nice to meet you", { kind: "slides" }),
      file("Homework 1 · Remember", { kind: "worksheet" }),
      file("Homework 2 · Listen and speak", { kind: "worksheet" }),
      file("Coach guide (do not share on screen)", { kind: "pdf" }),
    ])])])],
  });
  const library = buildLibrary(tracks);
  assert.deepEqual(library.series.slice(0, 2).map((series) => series.name), ["Speexify General", "Speexify Journey"]);
  const book = library.books.find((item) => item.series === "journey");
  assert.equal(book.title, "Speexify Journey A0");
  assert.equal(book.name, "First steps");
  const { files } = book.parts[0].units[0];
  assert.deepEqual(files.map((item) => item.type), ["slides", "homework", "homework", "extra"]);
  assert.deepEqual(files.slice(1).map((item) => item.detail), ["Homework 1 · Remember", "Homework 2 · Listen and speak", "Coach guide (do not share on screen)"]);
});

test("a new Speexify course gets its own place from the CMS, with no change here", () => {
  const course = (name, code) => ({
    _id: name,
    name,
    code,
    levels: [level("A0", [subLevel("A0 · First steps", [unit("Unit 01 · Hello!", { title: "A0", book: { title: `${name} book` } }, [
      file("Lesson · Hello!", { kind: "slides" }),
      file("Homework 1 · Build it", { kind: "worksheet" }),
    ])])])],
  });
  const [general, ...rest] = makeTracks();
  const tracks = [general, course("Speexify Ascend", "speexify-ascend"), course("Speexify Brand New"), course("Speexify Trial Session", "speexify-trial"), ...rest];
  const library = buildLibrary(tracks);
  const names = library.series.map((series) => series.name);
  assert.deepEqual(names.slice(0, 4), ["Speexify General", "Speexify Ascend", "Speexify Brand New", "English File"], "CMS order, before the course books");
  assert.ok(names.indexOf("Trial kit") > names.indexOf("Speakout"), "the trial kit keeps its place");
  const book = library.books.find((item) => item.series === "ascend");
  assert.equal(book.title, "Speexify Ascend A0");
  assert.deepEqual(book.parts[0].units[0].files.map((item) => item.type), ["slides", "homework"]);
});

test("a unit says what it is about, without the notes for teachers", () => {
  const tracks = makeTracks();
  const [first, second] = tracks[0].levels[0].subLevels[0].units;
  first.resources[0].description = "Warm-up, a story (Speakout B1 1A track 1.01), questions about the past and a short role-play.";
  second.title = "Unit 02 · Travel Basics / BBC Vlogs";
  const [about, opener] = buildLibrary(tracks).books[0].parts[0].units;
  assert.equal(about.about, "Warm-up, a story, questions about the past and a short role-play.");
  assert.equal(about.opener, false);
  assert.deepEqual([opener.name, opener.opener, opener.about], ["Travel Basics", true, ""]);
});

test("file names say what the file is, without repeating the book and unit", () => {
  const library = buildLibrary(makeTracks());
  const englishFile = library.books.find((book) => book.series === "english-file");
  assert.equal(englishFile.title, "English File Beginner");
  assert.deepEqual(englishFile.parts.map((part) => part.label), ["A1.1", "A1.2"]);
  const first = englishFile.parts[0].units[0];
  assert.deepEqual([first.no, first.name, first.group], ["1A", "Nice to meet you", "File 1"]);
  assert.deepEqual(
    first.files.map((item) => [item.label, item.detail, item.pages, item.recordings, item.number]),
    [["student", "", "7–8", 1, 0], ["workbook", "", "4–5", 0, 0], ["video", "Video 2", "", 0, 1], ["video", "Video 2", "", 0, 2]]
  );
  const speakout = library.books.find((book) => book.series === "speakout").parts[0].units[0];
  assert.deepEqual(speakout.files.map((item) => `${item.label}:${item.detail}`), [
    "student:", "notes:", "test:Quick Quiz 1B", "worksheet:vocabulary",
  ]);
  assert.equal(speakout.group, "Unit 1: Work and life");
});

test("lesson videos are counted inside their lesson", () => {
  const tracks = makeTracks();
  tracks[2].levels[1].subLevels[0].units[0].resources = [1, 2].map((no) =>
    file(`Pearson Business Partner B1 - Unit 6 Lesson 3 Video 6.3.${no}`, { kind: "video" }));
  const [first, second] = buildLibrary(tracks).books.find((book) => book.series === "speakout").parts[0].units[0].files;
  assert.deepEqual([first.detail, second.detail], ["Lesson 3 video 1", "Lesson 3 video 2"]);
  assert.ok(searchLibrary(buildLibrary(tracks), "6.3.2").length, "the number in the book still finds it");
});

test("a file uploaded twice shows once, and both ids open it", () => {
  const tracks = makeTracks();
  const library = buildLibrary(tracks);
  const [, , quiz, twin] = tracks[2].levels[1].subLevels[0].units[0].resources;
  assert.deepEqual(library.places[twin._id], library.places[quiz._id]);
});

test("search needs every word, and the best unit comes first", () => {
  const library = buildLibrary(makeTracks());
  const files = (query) => searchLibrary(library, query).flatMap((hit) => hit.files);
  const travel = searchLibrary(library, "travel");
  assert.equal(travel.length, 2);
  assert.equal(library.books[travel[0].book].series, "general");
  assert.equal(files("teacher notes").length, 1);
  assert.deepEqual(files("travel homework"), [1], "the homework, not the slides");
  assert.equal(searchLibrary(library, "b1.1 2")[0].unit, 1);
  assert.equal(files("فيديو").length, 2);
  assert.deepEqual(searchLibrary(library, "travel zebra"), []);
  assert.deepEqual(searchLibrary(library, " ?! "), []);
});

test("a step with only one choice is taken for the teacher", () => {
  const library = buildLibrary(makeTracks());
  const englishFile = library.books.findIndex((book) => book.series === "english-file");
  // Two levels: the teacher chooses. One part inside: nothing to choose.
  assert.deepEqual(fillPath(library, { series: "general" }), { series: "general" });
  assert.deepEqual(fillPath(library, { series: "general", book: 0 }), { series: "general", book: 0, part: 0 });
  // One edition, two parts, one unit in each.
  assert.deepEqual(fillPath(library, { series: "english-file" }), { group: "coursebooks", series: "english-file", book: englishFile });
  assert.equal(fillPath(library, { series: "english-file", book: englishFile, part: 1 }).unit, 0);
  // A single file is one click away.
  assert.equal(fillPath(library, { series: "more" }).unit, 0);
});

test("a step back skips the steps nobody chose", () => {
  const library = buildLibrary(makeTracks());
  const path = pathTo(library, { book: 0, part: 0, unit: 1, file: 1 });
  assert.deepEqual(path, { series: "general", book: 0, part: 0, unit: 1, file: 1 });
  const units = stepBack(library, path);
  assert.deepEqual(units, { series: "general", book: 0, part: 0 });
  assert.deepEqual(stepBack(library, units), { series: "general" });
  assert.deepEqual(stepBack(library, { series: "general" }), {});
  assert.deepEqual(stepBack(library, fillPath(library, { series: "more" })), {});
  assert.deepEqual(stepBack(library, {}), {});
});

test("the publishers' books share one row and keep their own names", () => {
  const library = buildLibrary(makeTracks());
  const inside = library.series.filter((series) => series.group);
  assert.deepEqual(inside.map((series) => series.name), ["English File", "Speakout"]);
  assert.ok(inside.every((series) => series.group.name === "Coursebooks"));

  // The row opens the list of books: none of them is picked for the teacher.
  assert.deepEqual(fillPath(library, { group: "coursebooks" }), { group: "coursebooks" });
  // A saved file or a search result lands inside the group, and back leads out.
  const speakout = library.books.findIndex((book) => book.series === "speakout");
  const path = pathTo(library, { book: speakout, part: 0, unit: 0, file: 0 });
  assert.deepEqual([path.group, path.series], ["coursebooks", "speakout"]);
  assert.deepEqual(stepBack(library, path), { group: "coursebooks" });
  assert.deepEqual(stepBack(library, { group: "coursebooks" }), {});
  // Moving to a series outside the group leaves it.
  assert.deepEqual(fillPath(library, { series: "general" }), { series: "general" });
});

test("two files of one unit are at the same place", () => {
  const library = buildLibrary(makeTracks());
  const [first, second] = library.books[0].parts[0].units[0].files.map((item) => library.places[item.id]);
  assert.ok(samePlace(first, second));
  assert.ok(!samePlace(first, { ...first, unit: 1 }));
  assert.ok(!samePlace(null, first));
});

test("a file can be saved for the teacher, for a learner, or both", () => {
  const entry = { id: "f1", title: "Slides" };
  const old = [{ id: "f0", title: "Starred last year" }, { id: "f1", title: "Slides" }];
  assert.ok(isSaved(old, "f0"));
  assert.ok(!isSaved(old, "f1", 7));

  const both = toggleSaved(old, entry, 7);
  assert.deepEqual(both.map((item) => item.id), ["f1", "f0"], "the newest comes first");
  assert.ok(isSaved(both, "f1") && isSaved(both, "f1", "7"));
  assert.deepEqual(savedFor(both, 7), ["f1"]);
  assert.deepEqual(savedFor(both, null), []);

  const onlyLearner = toggleSaved(both, entry);
  assert.ok(!isSaved(onlyLearner, "f1") && isSaved(onlyLearner, "f1", 7));
  assert.deepEqual(toggleSaved(onlyLearner, entry, 7).map((item) => item.id), ["f0"]);
  assert.deepEqual(toggleSaved(toggleSaved([], entry, 7), entry, 8)[0].for, [7, 8]);
});

test("a learner is at the last library file opened with them", () => {
  const library = buildLibrary(makeTracks());
  const id = library.books[0].parts[0].units[1].files[0].id;
  assert.deepEqual(lastPlace(library, [{ id }, { id: "upload:9" }]), library.places[id]);
  assert.equal(lastPlace(library, [{ id: "gone" }]), null);
  assert.equal(lastPlace(library, null), null);
});

test("suggestions follow the learner across the end of a book", () => {
  const library = buildLibrary(makeTracks());
  const last = { book: 0, part: 0, unit: 1, file: 0 };
  assert.deepEqual(
    suggestFiles(library, last).map((item) => `${item.reason} ${names(library, item.place)}`),
    ["homework 02 homework", "lesson 02 slides", "next 01 slides", "last_homework 01 homework"]
  );
  assert.equal(suggestFiles(library, last)[2].place.book, 1);
  // The first unit has nothing before it, a course book ends where it ends.
  assert.equal(suggestFiles(library, { ...last, unit: 0 }).length, 3);
  const speakout = library.books.findIndex((book) => book.series === "speakout");
  assert.deepEqual(suggestFiles(library, { book: speakout, part: 0, unit: 0, file: 0 }).map((item) => item.reason), ["lesson"]);
  assert.deepEqual(suggestFiles(library, null), []);
});

test("upcoming learners: soonest first, each once, no canceled lessons", () => {
  const amr = { id: 1, name: "Amr Ali" };
  const mona = { id: 2, name: "Mona" };
  const list = upcomingLearners([
    { id: 10, status: "canceled", learners: [mona] },
    { id: 11, status: "scheduled", learners: [amr] },
    { id: 12, status: "scheduled", learners: [amr, mona] },
    { id: 13, learners: undefined },
  ]);
  assert.deepEqual(list.map((item) => [item.learner.name, item.session.id]), [["Amr Ali", 11], ["Mona", 12]]);
});

test("a learner's place skips a missed lesson and survives a failed request", async () => {
  const library = buildLibrary(makeTracks());
  const id = library.books[0].parts[0].units[1].files[0].id;
  const amr = { id: 1, name: "Amr" };
  const past = [
    { id: 5, status: "canceled", learners: [amr] },
    { id: 4, status: "completed", learners: [amr] },
    { id: 3, status: "completed", learners: [{ id: 9 }] },
    { id: 2, status: "completed", learners: [amr] },
    { id: 1, status: "completed", learners: [amr] },
  ];
  const lessons = lessonsWith(past, 1);
  assert.deepEqual(lessons.map((lesson) => lesson.id), [4, 2, 1]);
  const used = { 4: [], 1: [{ id }] };
  const asked = [];
  const getUsed = async (sessionId) => {
    asked.push(sessionId);
    if (!used[sessionId]) throw new Error("Network Error");
    return used[sessionId];
  };
  assert.deepEqual(await findPlace(library, lessons, getUsed), library.places[id]);
  assert.deepEqual(asked, [4, 2, 1]);
  assert.equal(await findPlace(library, [], getUsed), null);
});

test("first names keep compound names together", () => {
  assert.equal(firstName({ name: "Omar Adel" }), "Omar");
  assert.equal(firstName({ name: "Abd El Rahman Ali" }), "Abd El Rahman");
  assert.equal(firstName({ name: "عبد الله حسن" }), "عبد الله");
  assert.equal(firstName({ name: " ", email: "sara@example.com" }), "sara");
  assert.equal(firstName(null), "");
});

test("lesson times are said the way people say them, in the teacher's time zone", () => {
  const now = new Date("2026-12-26T20:30:00Z"); // 22:30 in Cairo
  const say = (startAt) => lessonMoment(startAt, { timeZone: "Africa/Cairo", now });
  assert.equal(say("2026-12-26T21:00:00Z").kind, "today");
  assert.equal(say("2026-12-26T22:30:00Z").kind, "tomorrow"); // 00:30 the next day
  assert.equal(say("2026-12-26T20:00:00Z").kind, "now");
  assert.deepEqual(say("2026-12-29T16:00:00Z"), { kind: "day", time: "6:00 PM", day: "Tuesday" });
  assert.equal(lessonMoment("", { now }), null);
});
