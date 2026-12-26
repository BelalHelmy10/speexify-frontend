import test from "node:test";
import assert from "node:assert/strict";
import {
  buildShelf,
  firstFile,
  lastPlace,
  lookUp,
  matchingBooks,
  searchShelf,
  suggestFiles,
} from "../lib/materialsShelf.mjs";
import { findPlace, firstName, lessonsWith, upcomingLearners } from "../lib/learnerPlaces.mjs";
import { lessonMoment } from "../lib/lessonMoment.mjs";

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

function library() {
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

const names = (shelf, place) => {
  const { unit: at, file: it } = lookUp(shelf, place);
  return `${at.no} ${it.label}`.trim();
};

test("every file has a place on the shelf, in series order", () => {
  const tracks = library();
  const shelf = buildShelf(tracks);
  assert.deepEqual(shelf.books.map((book) => `${book.series} ${book.code}`), [
    "general B1.1", "general B1.2", "english-file A1", "speakout A2+", "more C1",
  ]);
  const ids = tracks.flatMap((track) => track.levels.flatMap((l) => l.subLevels.flatMap((s) => s.units.flatMap((u) => u.resources.map((r) => r._id)))));
  ids.forEach((id) => assert.ok(shelf.places[id], `${id} is lost`));
  assert.equal(buildShelf(tracks), shelf, "the same library is only built once");
});

test("a book nobody listed still gets a spine", () => {
  const book = buildShelf(library()).books.at(-1);
  assert.equal(book.name, "New Book");
  assert.equal(book.seriesName, "More books");
});

test("planned Speexify Business keeps an empty place until it has files", () => {
  const tracks = library();
  assert.equal(buildShelf(tracks).planned.name, "Speexify Business");
  const ready = library();
  ready[1].levels[0].subLevels[0].units[0].resources = [file("Unit 01 · Meetings · Slides", { kind: "slides" })];
  const shelf = buildShelf(ready);
  assert.equal(shelf.planned, null);
  assert.ok(shelf.books.some((book) => book.title === "Speexify Business B1.1"));
});

test("file names say what the file is, without repeating the book and unit", () => {
  const shelf = buildShelf(library());
  const englishFile = shelf.books.find((book) => book.series === "english-file");
  assert.equal(englishFile.title, "English File Beginner");
  assert.deepEqual(englishFile.parts.map((part) => part.label), ["A1.1", "A1.2"]);
  const first = englishFile.parts[0].units[0];
  assert.deepEqual([first.no, first.name, first.group], ["1A", "Nice to meet you", "File 1"]);
  assert.deepEqual(
    first.files.map((item) => [item.label, item.detail, item.pages, item.recordings, item.number]),
    [["student", "", "7–8", 1, 0], ["workbook", "", "4–5", 0, 0], ["video", "Video 2", "", 0, 1], ["video", "Video 2", "", 0, 2]]
  );
  const speakout = shelf.books.find((book) => book.series === "speakout").parts[0].units[0];
  assert.deepEqual(speakout.files.map((item) => `${item.label}:${item.detail}`), [
    "student:", "notes:", "test:Quick Quiz 1B", "worksheet:vocabulary",
  ]);
  assert.equal(speakout.group, "Unit 1: Work and life");
});

test("a file uploaded twice shows once, and both ids open it", () => {
  const tracks = library();
  const shelf = buildShelf(tracks);
  const [, , quiz, twin] = tracks[2].levels[1].subLevels[0].units[0].resources;
  assert.deepEqual(shelf.places[twin._id], shelf.places[quiz._id]);
});

test("search needs every word, and the best unit comes first", () => {
  const shelf = buildShelf(library());
  const travel = searchShelf(shelf, "travel");
  assert.equal(travel.hits.length, 2);
  assert.equal(shelf.books[travel.hits[0].book].series, "general");
  assert.equal(searchShelf(shelf, "teacher notes").total, 1);
  assert.equal(searchShelf(shelf, "travel homework").total, 1);
  assert.equal(searchShelf(shelf, "b1.1 2").hits[0].unit, 1);
  assert.equal(searchShelf(shelf, "فيديو").total, 2);
  assert.equal(searchShelf(shelf, "travel zebra").total, 0);
  assert.equal(searchShelf(shelf, " ?! ").total, 0);
  assert.equal(searchShelf(shelf, "travel", { level: "A1" }).total, 1);
  assert.equal(searchShelf(shelf, "travel", { type: "homework" }).total, 1);
});

test("level and type buttons pick the matching books", () => {
  const shelf = buildShelf(library());
  const codes = (options) => [...matchingBooks(shelf, options)].map((index) => shelf.books[index].code);
  assert.deepEqual(codes({ level: "B1" }), ["B1.1", "B1.2"]);
  assert.deepEqual(codes({ type: "notes" }), ["A2+"]);
  assert.deepEqual(codes({ level: "B1", type: "notes" }), []);
  assert.equal(codes().length, shelf.books.length);
  assert.equal(firstFile(shelf.books[0].parts[0].units[0], "homework"), 1);
  assert.equal(firstFile(shelf.books[0].parts[0].units[0], "video"), 0);
});

test("a learner is at the last library file opened with them", () => {
  const shelf = buildShelf(library());
  const id = shelf.books[0].parts[0].units[1].files[0].id;
  assert.deepEqual(lastPlace(shelf, [{ id }, { id: "upload:9" }]), shelf.places[id]);
  assert.equal(lastPlace(shelf, [{ id: "gone" }]), null);
  assert.equal(lastPlace(shelf, null), null);
});

test("suggestions follow the learner across the end of a book", () => {
  const shelf = buildShelf(library());
  const last = { book: 0, part: 0, unit: 1, file: 0 };
  assert.deepEqual(
    suggestFiles(shelf, last).map((item) => `${item.reason} ${names(shelf, item.place)}`),
    ["homework 02 homework", "lesson 02 slides", "next 01 slides", "last_homework 01 homework"]
  );
  assert.equal(suggestFiles(shelf, last)[2].place.book, 1);
  // The first unit has nothing before it, a course book ends where it ends.
  assert.equal(suggestFiles(shelf, { ...last, unit: 0 }).length, 3);
  const speakout = shelf.books.findIndex((book) => book.series === "speakout");
  assert.deepEqual(suggestFiles(shelf, { book: speakout, part: 0, unit: 0, file: 0 }).map((item) => item.reason), ["lesson"]);
  assert.deepEqual(suggestFiles(shelf, null), []);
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
  const shelf = buildShelf(library());
  const id = shelf.books[0].parts[0].units[1].files[0].id;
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
  assert.deepEqual(await findPlace(shelf, lessons, getUsed), shelf.places[id]);
  assert.deepEqual(asked, [4, 2, 1]);
  assert.equal(await findPlace(shelf, [], getUsed), null);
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
