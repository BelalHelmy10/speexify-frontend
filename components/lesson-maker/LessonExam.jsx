"use client";
// The coach's page for the real test exercise: check it, run it now, or send it.
import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Examiner from "@/components/ielts/Examiner";
import TestResult from "@/components/ielts/TestResult";
import TestScreen from "@/components/ielts/TestScreen";
import { markTest, numbersOf } from "@/lib/ieltsTest.mjs";
import "@/styles/ielts.scss";
import SendHomework from "./SendHomework";
import api, { apiError } from "./lessonMakerApi";

const NEWS_MS = 5000;

export default function LessonExam() {
  const router = useRouter();
  const prefix = usePathname()?.startsWith("/ar") ? "/ar" : "";
  const search = useSearchParams();
  const id = search.get("lesson");
  const url = `/lesson-maker/${id}/exam`;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [run, setRun] = useState(null); // { startedAt, answers, done } while it is taken here
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      let { data: { exam } } = await api.get(url, { params: { t: Date.now() } });
      // A lesson from before gets its exercise now, the first time its coach looks.
      if (exam.state === "none" && exam.canRemake) exam = (await api.post(url, {})).data.exam;
      setData(exam);
      setError("");
    } catch (err) {
      setError(apiError(err, "Couldn’t load the test. Check your connection and try again."));
    }
  }, [url]);
  useEffect(() => { if (id) load(); }, [id, load]);
  const making = data?.state === "making";
  useEffect(() => {
    if (!making) return undefined;
    const timer = setInterval(load, NEWS_MS);
    return () => clearInterval(timer);
  }, [making, load]);

  async function make(again) {
    if (again && !window.confirm("Make a new test for this lesson? What you already sent to learners stays the same.")) return;
    try {
      setRun(null);
      setData((await api.post(url, { again })).data.exam);
      setError("");
    } catch (err) {
      setError(apiError(err, "That didn’t work. Please try again."));
    }
  }

  const exam = data?.exam;
  const soundUrl = (n) => `/api/lesson-maker/${id}/exam/sound/${n}`;
  if (run && !run.done) {
    return (
      <TestScreen id={`coach-${id}-${run.startedAt}`} name={data.name} exam={exam} soundUrl={soundUrl} answers={run.answers} startedAt={run.startedAt} minutes={data.minutes}
        onAnswer={(key, value) => setRun((r) => ({ ...r, answers: { ...r.answers, [key]: value } }))} onFinish={() => setRun((r) => ({ ...r, done: true }))} />
    );
  }
  const back = () => router.push(search.get("from") === "resources" ? `${prefix}/resources?file=${encodeURIComponent(`${id}:test`)}` : `${prefix}/lesson-maker?lesson=${id}`);
  const speaking = exam?.skill === "speaking";
  const ready = data?.state === "ready";
  const step = !data ? "" : data.done < data.total && !(speaking && exam) ? `Writing it${data.total > 1 ? `, part ${data.done + 1} of ${data.total}` : ""}. Another AI then takes the test to check the answers.` : `Recording the voices${data.total > 1 ? `, ${data.recorded + 1} of ${data.total}` : ""}.`;

  return (
    <>
    <div className="adm-lm lm-exam">
      <button type="button" className="adm-lm-back" onClick={back}><ArrowLeft size={18} aria-hidden="true" /> Back</button>
      <header className="adm-lm-head"><h1>{data?.name || "Real test"}</h1>{data ? <p>{data.lesson.title}</p> : null}</header>
      {error ? <p className="adm-lm-error" role="alert">{error} <button type="button" onClick={load}>Try again</button></p> : null}
      {data?.error && !making ? <p className="adm-lm-error" role="alert">{data.error} {data.canRemake ? <button type="button" onClick={() => make(false)}>Go on</button> : null}</p> : null}
      {making ? <p className="lm-hw__wait" role="status">{step} It takes a few minutes. You can leave this page.</p> : null}
      {ready && !speaking ? (
        <div className="lm-exam__do">
          <div>
            <h2>In class</h2>
            <p>{exam.skill === "listening" ? "In Google Meet, choose Present now, then A tab, so your learner hears the recording. They say the answers and you type them." : "Share this tab. The clock starts when you press Start."}</p>
            <button type="button" className="adm-lm-main" onClick={() => setRun({ startedAt: Date.now(), answers: {}, done: false })}>Start the test here</button>
          </div>
          <div>
            <h2>On their own screen</h2>
            <p>The best way: they take it alone on a computer, with the real time, and you see the result.</p>
            <button type="button" className="adm-lm-main" onClick={() => setSending(true)}>Send to a class</button>
          </div>
        </div>
      ) : null}
      {ready && data.canRemake && data.doubts.length ? (
        <p className="adm-lm-error" role="note">Please check {data.doubts.some((d) => d.n) ? `${data.doubts.length === 1 ? "question" : "questions"} ${data.doubts.map((d) => d.n).filter(Boolean).join(", ")}: the AI that took the test got another answer.` : "the answers yourself: nobody else has tried this test yet."}</p>
      ) : null}
    </div>
    <div className="it-coach">
      {speaking && exam?.speaking ? <Examiner id={id} speaking={exam.speaking} numbers={exam.numbers} prefix={prefix} /> : null}
      {exam && !speaking && (ready || exam.parts.length > 0) && !making ? (
        <div className="it-paper">
          <h2>{run?.done ? "The result" : "Only you see this: the test with its answers"}</h2>
          <TestResult exam={exam} answers={run?.answers} marks={run?.done ? markTest(exam, run.answers) : {}} soundUrl={soundUrl} hideScore={!run?.done} />
        </div>
      ) : null}
    </div>
    <div className="adm-lm lm-exam">
      {ready && data.canRemake ? <div className="adm-lm-minor"><button type="button" onClick={() => make(true)}>Make a new test</button></div> : null}
      {sending ? <SendHomework lessonId={id} title={data.name} later="Cancel" only={{ id: data.id, name: data.name, minutes: data.minutes, tasks: Array.from({ length: exam.parts.flatMap(numbersOf).length }) }} onClose={() => setSending(false)} /> : null}
    </div>
    </>
  );
}
