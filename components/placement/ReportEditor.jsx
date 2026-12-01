"use client";

// Write, edit and publish a learner's placement report. Admins and coaches
// share this editor. The server decides what each person may do and sends it
// as `permissions`; this page only shows or hides the matching buttons.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Eye, EyeOff, History, Loader2, Plus, Save, Send, Trash2, X } from "lucide-react";
import api from "@/lib/api";
import { useToast } from "@/components/ToastProvider";
import { PlacementReportSheet, ScaledSheet } from "./PlacementReportSheet";
import { BANDS, SHEET_COPY, SKILLS } from "./placementCopy";
import { EDITOR_COPY, formatDay } from "./editorCopy";
import "@/styles/placement-report.scss";

// The most lines, and characters in each line, that the server accepts.
const LIMITS = { canDo: [5, 200], strengths: [6, 120], focus: [6, 120] };
const REPLACED_ON_BAND_CHANGE = ["levelName", "description", "canDo", "start", "goal"];

function errorText(e, fallback) {
  const data = e?.response?.data;
  if (data?.details?.length) return `${data.error}: ${data.details.map((d) => `${d.path} ${d.message}`).join("; ")}`;
  return data?.error || fallback;
}

function Field({ label, value, onChange, multiline, dir, rows = 3, maxLength, readOnly, hint }) {
  const common = {
    className: "pr-admin__input",
    value: value || "",
    dir,
    maxLength,
    readOnly,
    onChange: (e) => onChange?.(e.target.value),
  };
  return (
    <label className="pr-admin__field">
      <span>{label}</span>
      {multiline ? <textarea rows={rows} {...common} /> : <input type="text" {...common} />}
      {hint ? <small className="pr-hint">{hint}</small> : null}
    </label>
  );
}

function ListEditor({ label, items, onChange, dir, kind, c }) {
  const list = Array.isArray(items) ? items : [];
  const [limit, maxLength] = LIMITS[kind];
  return (
    <div className="pr-admin__field">
      <span>{label}</span>
      <div className="pr-admin__list">
        {list.map((item, i) => (
          <div key={i} className="pr-admin__list-row">
            <input
              type="text"
              className="pr-admin__input"
              aria-label={`${label} ${i + 1}`}
              dir={dir}
              value={item}
              maxLength={maxLength}
              onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <button type="button" className="pr-admin__icon-btn" aria-label={c.removeLine(i + 1)} onClick={() => onChange(list.filter((_, j) => j !== i))}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        {list.length < limit ? (
          <button type="button" className="pr-admin__add" onClick={() => onChange([...list, ""])}>
            <Plus size={15} aria-hidden="true" /> {c.addLine}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function BandOptions({ placeholder }) {
  return (
    <>
      {placeholder ? <option value="">{placeholder}</option> : null}
      {BANDS.map((b) => (
        <option key={b} value={b}>{b}</option>
      ))}
    </>
  );
}

function TestSummary({ test, c, locale }) {
  const names = SHEET_COPY[locale].skillNames;
  if (!test) {
    return (
      <section className="pr-admin__card pr-admin__test">
        <h2>{c.testTitle}</h2>
        <p className="pr-hint">{c.testNone}</p>
      </section>
    );
  }
  const scores = [
    [c.testScore, test.score],
    [names.grammar, test.sectionScores?.grammar],
    [names.reading, test.sectionScores?.reading],
    [names.listening, test.sectionScores?.listening],
  ].filter(([, value]) => typeof value === "number");
  return (
    <section className="pr-admin__card pr-admin__test">
      <h2>{c.testTitle}</h2>
      <p>
        <strong>{test.status === "reviewed" ? c.testReviewed(test.cefr) : c.testWaiting}</strong>
        <span className="pr-hint"> · {c.testTaken}: {formatDay(test.createdAt, locale)}</span>
      </p>
      {scores.length ? (
        <>
          <dl className="pr-admin__scores">
            {scores.map(([label, value]) => (
              <div key={label}><dt>{label}</dt><dd dir="ltr">{value}%</dd></div>
            ))}
          </dl>
          <p className="pr-hint">{c.testScoresNote}</p>
        </>
      ) : null}
    </section>
  );
}

export default function ReportEditor({ learnerId, locale = "en", backHref, backLabel, asCoach = false }) {
  const c = EDITOR_COPY[locale] || EDITOR_COPY.en;
  const rtl = locale === "ar";
  const { toast, confirmModal } = useToast();

  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(""); // "", "denied" or a message
  const [activeId, setActiveId] = useState(null); // a report id, "new" or "start"
  const [draft, setDraft] = useState(null);
  const [startBand, setStartBand] = useState("");
  const [previewLang, setPreviewLang] = useState(locale);
  const [busy, setBusy] = useState("");
  const [dirty, setDirty] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [problem, setProblem] = useState("");
  const loadRun = useRef(0);

  const reports = useMemo(() => data?.reports || [], [data]);
  const active = useMemo(() => reports.find((r) => r.id === activeId) || null, [reports, activeId]);
  const current = reports.find((r) => r.isCurrent) || null;
  const isNew = activeId === "new";
  const can = isNew ? { edit: true, publish: true, hide: false, delete: true } : active?.permissions || {};
  const status = isNew ? "new" : active?.status;
  const suggestion = data?.suggestion || { level: null, band: null, options: [] };
  const coachSigned = data?.viewerRole === "teacher";
  const learnerName = data?.learner?.name || c.learner;
  const mismatch = Boolean(draft && can.edit && suggestion.level && !suggestion.options.includes(draft.band));

  const select = useCallback((report) => {
    setActiveId(report ? report.id : "start");
    setDraft(report ? report.content : null);
    setDirty(false);
    setConflict(false);
    setProblem("");
  }, []);

  const load = useCallback(async (selectId) => {
    const run = ++loadRun.current;
    try {
      const res = await api.get(`/learners/${learnerId}/placement-reports`);
      if (run !== loadRun.current) return;
      setData(res.data);
      setLoadError("");
      const list = res.data.reports || [];
      select(list.find((r) => r.id === selectId) || list[0] || null);
      // Only an exact level is filled in. For A2, the coach chooses A2.1 or A2.2.
      setStartBand(res.data.suggestion?.band || "");
    } catch (e) {
      if (run !== loadRun.current) return;
      setLoadError(e?.response?.status === 403 ? "denied" : errorText(e, c.loadFailed));
    }
  }, [learnerId, select, c.loadFailed]);

  useEffect(() => {
    void load();
    const runs = loadRun;
    return () => { runs.current += 1; };
  }, [load]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const okToLeave = async () => !dirty || confirmModal(c.confirmLeave);

  const fetchDefaults = (band) => api.get("/placement-reports/defaults", { params: { band } }).then((res) => res.data.content);

  const startNew = async () => {
    if (!startBand) return;
    setBusy("defaults");
    try {
      setDraft(await fetchDefaults(startBand));
      setActiveId("new");
      setDirty(true);
      setProblem("");
    } catch (e) {
      toast.error(errorText(e, c.defaultsFailed));
    } finally {
      setBusy("");
    }
  };

  const update = (path, value) => {
    setDirty(true);
    setProblem("");
    setDraft((before) => {
      const next = structuredClone(before);
      let node = next;
      for (let i = 0; i < path.length - 1; i += 1) node = node[path[i]];
      node[path[path.length - 1]] = value;
      return next;
    });
  };

  const changeBand = async (band) => {
    const useDefaults = await confirmModal(c.confirmBand(band));
    if (!useDefaults) {
      update(["band"], band);
      return;
    }
    try {
      const defaults = await fetchDefaults(band);
      setDirty(true);
      setDraft((before) => {
        const next = structuredClone(before);
        next.band = band;
        for (const lang of ["en", "ar"]) {
          for (const key of REPLACED_ON_BAND_CHANGE) next[lang][key] = defaults[lang][key];
        }
        return next;
      });
    } catch (e) {
      toast.error(errorText(e, c.defaultsFailed));
    }
  };

  const addPhrase = (kind, phrase) => {
    setDirty(true);
    setDraft((before) => {
      const next = structuredClone(before);
      for (const lang of ["en", "ar"]) {
        const list = next[lang][kind] || [];
        if (!list.includes(phrase[lang]) && list.length < LIMITS[kind][0]) list.push(phrase[lang]);
        next[lang][kind] = list;
      }
      return next;
    });
  };

  const failed = (e, fallback) => {
    if (e?.response?.data?.code === "REPORT_CHANGED") setConflict(true);
    else toast.error(errorText(e, fallback));
  };

  const findProblem = () => {
    const unset = SKILLS.filter((skill) => !draft?.skills?.[skill]);
    if (unset.length) return c.missing(unset.map((skill) => SHEET_COPY[locale].skillNames[skill]));
    const blank = ["en", "ar"].some((lang) => !draft[lang].levelName.trim() || !draft[lang].description.trim());
    return blank ? c.missingWording : "";
  };

  /** Saves the form. Returns the saved report, or null if it couldn't be saved. */
  const persist = async () => {
    const res = isNew
      ? await api.post(`/learners/${learnerId}/placement-reports`, { content: draft })
      : await api.put(`/placement-reports/${activeId}`, { content: draft, expectedUpdatedAt: active?.updatedAt });
    return res.data.report;
  };

  const save = async () => {
    if (status === "published") {
      const missing = findProblem();
      setProblem(missing);
      if (missing) return;
    }
    setBusy("save");
    try {
      const saved = await persist();
      await load(saved.id);
      toast.success(status === "published" ? c.savedLive : c.savedDraft);
    } catch (e) {
      failed(e, c.saveFailed);
    } finally {
      setBusy("");
    }
  };

  const publish = async () => {
    const missing = findProblem();
    setProblem(missing);
    if (missing) return;
    const again = Boolean(active?.publishedAt);
    const lines = [again ? c.confirmShow(learnerName) : c.confirmPublish(learnerName)];
    if (current && current.id !== active?.id) {
      const behind = again && new Date(current.publishedAt) > new Date(active.publishedAt);
      lines.push(behind ? c.confirmStaysBehind(current.band) : c.confirmReplaces(current.band));
    }
    if (mismatch) lines.push(c.mismatch(draft.band, suggestion.level));
    if (!(await confirmModal(lines.join(" ")))) return;

    setBusy("publish");
    let saved = active;
    try {
      if (dirty || isNew) saved = await persist();
    } catch (e) {
      failed(e, c.saveFailed);
      setBusy("");
      return;
    }
    try {
      const res = await api.post(`/placement-reports/${saved.id}/publish`, { expectedUpdatedAt: saved.updatedAt });
      await load(saved.id);
      toast.success(res.data.notified ? c.publishedToast : c.shownToast);
    } catch (e) {
      // The wording is already saved, so open that report instead of leaving
      // a "new" form that would save a second copy.
      await load(saved.id);
      toast.error(errorText(e, c.publishFailed));
    } finally {
      setBusy("");
    }
  };

  const hide = async () => {
    const lines = [dirty ? `${c.unsaved} ${c.confirmHide}` : c.confirmHide];
    if (active?.isCurrent) {
      const next = reports
        .filter((r) => r.id !== active.id && r.status === "published")
        .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt) || b.id - a.id)[0];
      lines.push(next ? c.confirmHideNext(next.band) : c.confirmHideNone);
    }
    if (!(await confirmModal(lines.join(" ")))) return;
    setBusy("hide");
    try {
      await api.post(`/placement-reports/${activeId}/unpublish`, { expectedUpdatedAt: active?.updatedAt });
      await load(activeId);
    } catch (e) {
      failed(e, c.hideFailed);
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (isNew) {
      if (await okToLeave()) select(reports[0] || null);
      return;
    }
    if (!(await confirmModal(c.confirmDelete))) return;
    setBusy("delete");
    try {
      await api.delete(`/placement-reports/${activeId}`);
      await load();
    } catch (e) {
      failed(e, c.deleteFailed);
    } finally {
      setBusy("");
    }
  };

  const Back = rtl ? ArrowRight : ArrowLeft;
  const spinner = <Loader2 size={16} className="pr-spin" aria-hidden="true" />;
  const frame = (children) => (
    <main className="pr-admin" dir={rtl ? "rtl" : "ltr"} lang={locale}>
      <Link
        href={backHref}
        className="pr-page__back"
        onClick={(e) => { if (dirty && !window.confirm(c.confirmLeave)) e.preventDefault(); }}
      >
        <Back size={15} aria-hidden="true" /> {backLabel}
      </Link>
      {children}
    </main>
  );

  if (loadError) {
    const denied = loadError === "denied";
    return frame(
      <section className="pr-empty" role="alert">
        <h2>{denied ? c.noAccessTitle : c.loadFailed}</h2>
        <p>{denied ? c.noAccessBody : loadError}</p>
        {denied ? null : <button type="button" className="pr-download" onClick={() => load()}>{c.tryAgain}</button>}
      </section>
    );
  }
  if (!data) return frame(<p className="pr-hint" role="status">{c.loading}</p>);

  const preview = draft
    ? {
        ...(active || {}),
        band: draft.band,
        content: draft,
        learner: data.learner,
        number: active?.number || "",
        publishedAt: active?.publishedAt || null,
        createdAt: active?.createdAt || new Date().toISOString(),
      }
    : null;
  const badge = status === "published" && !active?.isCurrent ? "older" : status;
  const bilingual = (key, enLabel, arLabel, props = {}) => (
    <>
      <Field label={`${enLabel} · English`} dir="ltr" value={draft.en[key]} onChange={(v) => update(["en", key], v)} {...props} />
      <Field label={`${arLabel} · العربية`} dir="rtl" value={draft.ar[key]} onChange={(v) => update(["ar", key], v)} {...props} />
    </>
  );

  const previewPanel = draft ? (
    <>
      <div className="pr-lang">
        <Eye size={16} aria-hidden="true" />
        <span id="pr-preview-label">{c.preview}</span>
        <div className="pr-lang__group" role="group" aria-labelledby="pr-preview-label">
          <button type="button" aria-pressed={previewLang === "en"} onClick={() => setPreviewLang("en")}>English</button>
          <button type="button" aria-pressed={previewLang === "ar"} onClick={() => setPreviewLang("ar")} lang="ar">العربية</button>
        </div>
      </div>
      <ScaledSheet>
        <PlacementReportSheet report={preview} lang={previewLang} />
      </ScaledSheet>
    </>
  ) : null;

  return frame(
    <>
      <div className="pr-admin__top">
        <div>
          <div className="pr-admin__kicker">{c.kicker}</div>
          <h1 className="pr-admin__title"><bdi>{learnerName}</bdi></h1>
          <p className="pr-admin__meta"><bdi>{data.learner?.email}</bdi></p>
        </div>
        {status ? <span className={`pr-admin__status pr-admin__status--${status}`}>{c[`badge_${badge}`]}</span> : null}
      </div>

      {asCoach && data.viewerRole === "admin" ? <p className="pr-admin__notice">{c.viewingAsCoach}</p> : null}

      {conflict ? (
        <section className="pr-admin__error" role="alert">
          <strong>{c.conflictTitle}</strong>
          <p>{c.conflictBody}</p>
          <button type="button" className="pr-admin__btn" onClick={() => load(activeId)}>{c.conflictButton}</button>
        </section>
      ) : null}

      <TestSummary test={data.latestAssessment} c={c} locale={locale} />

      {reports.length ? (
        <div className="pr-admin__history" role="group" aria-label={c.reportsFor}>
          {reports.map((r) => (
            <button
              type="button"
              key={r.id}
              aria-pressed={r.id === activeId}
              onClick={async () => { if (r.id !== activeId && (await okToLeave())) select(r); }}
            >
              <bdi>{r.number}</bdi> · <bdi>{r.band}</bdi> · {c[`status_${r.status}`]}
              {r.isCurrent ? <em>{c.current}</em> : null}
              <span>
                {formatDay(r.publishedAt || r.updatedAt, locale)}
                {r.author?.name ? <> · {c.by(r.author.name)}</> : null}
              </span>
            </button>
          ))}
          {!isNew && activeId !== "start" ? (
            <button type="button" onClick={async () => { if (await okToLeave()) select(null); }}>
              <Plus size={14} aria-hidden="true" /> {c.newReport}
            </button>
          ) : null}
        </div>
      ) : null}

      {!draft ? (
        <section className="pr-admin__card pr-admin__start">
          <h2>{c.startTitle}</h2>
          <p>{c.startBody}</p>
          {suggestion.level ? (
            <p className="pr-admin__suggest" id="pr-suggest">
              {suggestion.band ? c.startExact(suggestion.level) : c.startRange(suggestion.level, suggestion.options)}
            </p>
          ) : null}
          <div className="pr-admin__row">
            <label className="pr-admin__field pr-admin__field--inline">
              <span>{c.level}</span>
              <select
                className="pr-admin__input"
                value={startBand}
                aria-describedby={suggestion.level ? "pr-suggest" : undefined}
                onChange={(e) => setStartBand(e.target.value)}
              >
                <BandOptions placeholder={c.chooseLevel} />
              </select>
            </label>
            <button type="button" className="pr-download" onClick={startNew} disabled={!startBand || busy === "defaults"}>
              {busy === "defaults" ? spinner : null}
              {c.startButton}
            </button>
            {reports.length ? (
              <button type="button" className="pr-admin__btn" onClick={() => select(reports[0])}>{c.cancel}</button>
            ) : null}
          </div>
        </section>
      ) : !can.edit ? (
        <div className="pr-admin__reading">
          <section className="pr-admin__card">
            <h2>{c.readOnlyTitle}</h2>
            <p>{c.readOnlyBody(active?.author?.name)}</p>
          </section>
          {previewPanel}
        </div>
      ) : (
        <div className="pr-admin__layout">
          <fieldset className="pr-admin__form" disabled={Boolean(busy)}>
            <section className="pr-admin__card">
              <h2>{c.s1}</h2>
              <div className="pr-admin__grid">
                <label className="pr-admin__field">
                  <span>{c.overall}</span>
                  <select className="pr-admin__input" value={draft.band} onChange={(e) => changeBand(e.target.value)}>
                    <BandOptions />
                  </select>
                </label>
                <Field
                  label={c.coachName}
                  value={draft.coachName}
                  maxLength={80}
                  readOnly={coachSigned}
                  hint={coachSigned ? c.coachNameLocked : ""}
                  onChange={(v) => update(["coachName"], v)}
                />
              </div>
              {mismatch ? <p className="pr-admin__warning" role="status">{c.mismatch(draft.band, suggestion.level)}</p> : null}
              <p className="pr-hint" id="pr-skills-hint">{c.skillsHint}</p>
              <div className="pr-admin__grid pr-admin__grid--skills">
                {SKILLS.map((skill) => {
                  const unset = !draft.skills?.[skill];
                  return (
                    <label key={skill} className="pr-admin__field">
                      <span>{SHEET_COPY[locale].skillNames[skill]}</span>
                      <select
                        className={`pr-admin__input${unset ? " is-unset" : ""}`}
                        value={draft.skills?.[skill] || ""}
                        aria-invalid={Boolean(problem) && unset}
                        aria-describedby="pr-skills-hint"
                        onChange={(e) => update(["skills", skill], e.target.value || null)}
                      >
                        <BandOptions placeholder={c.chooseLevel} />
                      </select>
                    </label>
                  );
                })}
              </div>
            </section>

            <section className="pr-admin__card">
              <h2>{c.s2}</h2>
              <div className="pr-admin__bi">
                {bilingual("levelName", "Level name", "اسم المستوى", { maxLength: 60 })}
                {bilingual("description", "Description", "الوصف", { maxLength: 500, multiline: true })}
                <ListEditor kind="canDo" c={c} dir="ltr" label="What you can do now · English" items={draft.en.canDo} onChange={(v) => update(["en", "canDo"], v)} />
                <ListEditor kind="canDo" c={c} dir="rtl" label="ما يمكنك فعله الآن · العربية" items={draft.ar.canDo} onChange={(v) => update(["ar", "canDo"], v)} />
              </div>
            </section>

            {[["strengths", c.s3], ["focus", c.s4]].map(([kind, heading]) => (
              <section key={kind} className="pr-admin__card">
                <h2>{heading}</h2>
                <p className="pr-hint">{c.phrasesHint}</p>
                <div className="pr-admin__phrases">
                  {(data.phrases?.[kind] || []).map((phrase) => {
                    const on = draft.en[kind]?.includes(phrase.en);
                    return (
                      <button type="button" key={phrase.id} aria-pressed={on} disabled={on} onClick={() => addPhrase(kind, phrase)}>
                        {on ? "✓ " : "+ "}
                        {phrase[locale] || phrase.en}
                      </button>
                    );
                  })}
                </div>
                <div className="pr-admin__bi">
                  <ListEditor kind={kind} c={c} dir="ltr" label={`${SHEET_COPY.en[kind]} · English`} items={draft.en[kind]} onChange={(v) => update(["en", kind], v)} />
                  <ListEditor kind={kind} c={c} dir="rtl" label={`${SHEET_COPY.ar[kind]} · العربية`} items={draft.ar[kind]} onChange={(v) => update(["ar", kind], v)} />
                </div>
              </section>
            ))}

            <section className="pr-admin__card">
              <h2>{c.s5}</h2>
              <div className="pr-admin__bi">
                {bilingual("start", "Start", "البداية", { maxLength: 120 })}
                {bilingual("practise", "Practise", "التمرين", { maxLength: 120 })}
                {bilingual("goal", "Goal", "الهدف", { maxLength: 120 })}
                {bilingual("note", "Coach's note (optional)", "ملاحظة المدرّب (اختيارية)", { maxLength: 600, multiline: true })}
              </div>
            </section>
          </fieldset>

          <aside className="pr-admin__preview">
            <div className="pr-admin__actions">
              {status === "published" ? null : (
                <button type="button" className="pr-download" onClick={publish} disabled={Boolean(busy) || conflict || !can.publish}>
                  {busy === "publish" ? spinner : <Send size={16} aria-hidden="true" />}
                  {active?.publishedAt ? c.showAgain : c.publish}
                </button>
              )}
              <button type="button" className="pr-admin__btn" onClick={save} disabled={Boolean(busy) || conflict || !dirty}>
                {busy === "save" ? spinner : <Save size={16} aria-hidden="true" />}
                {status === "published" ? c.saveChanges : c.saveDraft}
              </button>
              {can.hide ? (
                <button type="button" className="pr-admin__btn" onClick={hide} disabled={Boolean(busy) || conflict}>
                  <EyeOff size={16} aria-hidden="true" /> {c.hide}
                </button>
              ) : null}
              {can.delete ? (
                <button type="button" className="pr-admin__btn pr-admin__btn--danger" onClick={remove} disabled={Boolean(busy)}>
                  <Trash2 size={16} aria-hidden="true" /> {isNew ? c.discard : c.deleteDraft}
                </button>
              ) : null}
            </div>
            {problem ? <p className="pr-admin__error" role="alert">{problem}</p> : null}
            {dirty ? <p className="pr-hint">{c.unsaved}</p> : null}
            {previewPanel}
            {active?.history?.length ? (
              <details className="pr-admin__card pr-admin__log">
                <summary><History size={16} aria-hidden="true" /> {c.history}</summary>
                <ol>
                  {active.history.map((h, i) => (
                    <li key={i}>
                      <strong>{c[`action_${h.action}`] || h.action}</strong>
                      {h.by ? <> · <bdi>{h.by}</bdi></> : null}
                      <span>
                        {formatDay(h.at, locale, true)}
                        {h.changed.length ? <> · {c.changedCount(h.changed.length)}</> : null}
                      </span>
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </aside>
        </div>
      )}
    </>
  );
}
