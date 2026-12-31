"use client";
// The IELTS test as homework: start, take it with every answer saved, hand it in.
import { useCallback, useEffect, useRef, useState } from "react";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { numbersOf } from "@/lib/ieltsTest.mjs";
import TestResult from "./TestResult";
import TestScreen from "./TestScreen";
import TestStart from "./TestStart";
import "@/styles/ielts.scss";

const SAVE_MS = 900;

export default function HomeworkTest({ homework, locale = "en", onChange }) {
  const { toast } = useToast();
  const [hw, setHw] = useState(homework);
  const [task] = hw.content.tasks;
  const open = ["ASSIGNED", "IN_PROGRESS"].includes(hw.status);
  const [answers, setAnswers] = useState(homework.answers?.[task.id] || {});
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const latest = useRef(answers);
  const version = useRef(homework.answersVersion || 0);
  const timer = useRef(null);
  const saving = useRef(null);
  const url = `/homework/${encodeURIComponent(hw.id)}`;
  const soundUrl = (n) => `/api${url}/test-sound/${n}`;

  const save = useCallback(() => {
    clearTimeout(timer.current);
    // One at a time, always with the newest answers.
    saving.current = (saving.current || Promise.resolve()).then(async () => {
      const now = latest.current;
      try {
        const { data } = await api.patch(`${url}/answers`, { answers: { [task.id]: now }, baseVersion: version.current });
        version.current = data.answersVersion;
        setUnsaved(false);
        return true;
      } catch (err) {
        const data = err?.response?.data;
        // This is the page the test is taken on: its answers are the right ones.
        if (data?.conflict) version.current = data.answersVersion;
        setUnsaved(true);
        timer.current = setTimeout(save, 4000);
        return false;
      }
    });
    return saving.current;
  }, [url, task.id]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open || !answers.startedAt) return undefined;
    const warn = (event) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [open, answers.startedAt]);

  const answer = useCallback((key, value) => {
    const next = { ...latest.current, [key]: value };
    if (value === "") delete next[key];
    latest.current = next;
    setAnswers(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(save, SAVE_MS);
  }, [save]);

  const finish = useCallback(async () => {
    setBusy(true);
    clearTimeout(timer.current);
    latest.current = { ...latest.current, finished: true };
    for (let tries = 0; tries < 3; tries += 1) {
      await saving.current;
      try {
        const { data } = await api.post(`${url}/submit`, { answers: { [task.id]: latest.current }, baseVersion: version.current });
        setHw(data.homework);
        setAnswers(data.homework.answers?.[task.id] || {});
        onChange?.(data.homework);
        window.scrollTo({ top: 0 });
        setBusy(false);
        return;
      } catch (err) {
        const data = err?.response?.data;
        if (data?.conflict) { version.current = data.answersVersion; continue; }
        toast.error(data?.error || "Your test couldn’t be sent. Check your connection and press Finish again.");
        break;
      }
    }
    setBusy(false);
  }, [url, task.id, toast, onChange]);

  if (!open) {
    return (
      <div className="hw-player">
        <header className="hw-head"><h1 className="hw-title">{hw.title}</h1></header>
        {hw.status === "SUBMITTED" ? <p className="hw-banner hw-banner--info">{locale === "ar" ? "وصل اختبارك إلى مدرّبك." : "Your coach has your test now."}</p> : null}
        {hw.teacherComments?.[task.id] || hw.teacherComments?.overall ? <div className="hw-note"><strong>{locale === "ar" ? "تعليق مدرّبك" : "Your coach’s comment"}</strong><p dir="auto">{[hw.teacherComments[task.id], hw.teacherComments.overall].filter(Boolean).join("\n")}</p></div> : null}
        <TestResult exam={task.exam} answers={answers} marks={hw.marks?.fields?.[task.id]} soundUrl={soundUrl} />
      </div>
    );
  }
  if (!answers.startedAt) {
    return <TestStart name={task.title} skill={task.exam.skill} minutes={task.minutes} questions={task.exam.parts.flatMap(numbersOf).length} onStart={() => answer("startedAt", String(Date.now()))} />;
  }
  return (
    <>
      <TestScreen id={hw.id} name={task.title} exam={task.exam} soundUrl={soundUrl} answers={answers} onAnswer={answer} startedAt={Number(answers.startedAt)} minutes={task.minutes} onFinish={finish} busy={busy} unsaved={unsaved} />
    </>
  );
}
