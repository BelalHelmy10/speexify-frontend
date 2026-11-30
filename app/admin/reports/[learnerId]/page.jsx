"use client";

// Admin: write, edit and publish a learner's placement report. Choosing a
// band fills in default wording in English and Arabic; every line stays
// editable, and the preview shows exactly what the learner will download.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Loader2, Plus, Save, Send, Trash2, X } from "lucide-react";
import api from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import { useToast } from "@/components/ToastProvider";
import AdminAccessFallback from "@/app/admin/components/AdminAccessFallback";
import AdminDashboardHeader from "@/app/admin/components/AdminDashboardHeader";
import { PlacementReportSheet, ScaledSheet } from "@/components/placement/PlacementReportSheet";
import { BANDS, SHEET_COPY, SKILLS } from "@/components/placement/placementCopy";
import "@/styles/admin.scss";
import "@/styles/placement-report.scss";

const LIST_LIMITS = { canDo: 5, strengths: 6, focus: 6 };
const REPLACED_ON_BAND_CHANGE = ["levelName", "description", "canDo", "start", "goal"];

function fmtDate(value) {
  if (!value) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
  } catch {
    return "";
  }
}

function errorText(e, fallback) {
  const data = e?.response?.data;
  if (data?.details?.length) return `${data.error}: ${data.details.map((d) => `${d.path} ${d.message}`).join("; ")}`;
  return data?.error || fallback;
}

function Field({ label, value, onChange, multiline, dir, rows = 3, maxLength }) {
  const common = {
    className: "pr-admin__input",
    value: value || "",
    dir,
    maxLength,
    onChange: (e) => onChange(e.target.value),
  };
  return (
    <label className="pr-admin__field">
      <span>{label}</span>
      {multiline ? <textarea rows={rows} {...common} /> : <input type="text" {...common} />}
    </label>
  );
}

function ListEditor({ label, items, onChange, dir, limit, placeholder }) {
  const list = Array.isArray(items) ? items : [];
  return (
    <div className="pr-admin__field">
      <span>{label}</span>
      <div className="pr-admin__list">
        {list.map((item, i) => (
          <div key={i} className="pr-admin__list-row">
            <input
              type="text"
              className="pr-admin__input"
              dir={dir}
              value={item}
              maxLength={200}
              onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <button type="button" className="pr-admin__icon-btn" aria-label={`Remove line ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        {list.length < limit ? (
          <button type="button" className="pr-admin__add" onClick={() => onChange([...list, ""])}>
            <Plus size={15} aria-hidden="true" /> {placeholder}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function AdminPlacementReportPage() {
  const params = useParams();
  const learnerId = Number(params?.learnerId);
  const { user, checking } = useAuth();
  const { toast, confirmModal } = useToast();
  const isAdmin = user?.role === "admin";

  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [activeId, setActiveId] = useState(null); // a report id, or "new"
  const [draft, setDraft] = useState(null);
  const [startBand, setStartBand] = useState("B1.1");
  const [previewLang, setPreviewLang] = useState("en");
  const [busy, setBusy] = useState("");
  const [dirty, setDirty] = useState(false);

  const active = useMemo(() => data?.reports?.find((r) => r.id === activeId) || null, [data, activeId]);

  const load = useCallback(async (selectId) => {
    try {
      const res = await api.get(`/admin/learners/${learnerId}/placement-reports`);
      setData(res.data);
      setLoadError("");
      const reports = res.data.reports || [];
      const pick = reports.find((r) => r.id === selectId) || reports[0] || null;
      if (pick) {
        setActiveId(pick.id);
        setDraft(pick.content);
      } else {
        setActiveId(null);
        setDraft(null);
        const suggested = res.data.latestAssessment?.cefr;
        if (BANDS.includes(suggested)) setStartBand(suggested);
      }
      setDirty(false);
    } catch (e) {
      setLoadError(errorText(e, "Failed to load this learner's reports"));
    }
  }, [learnerId]);

  useEffect(() => {
    if (!checking && isAdmin && learnerId) load();
  }, [checking, isAdmin, learnerId, load]);

  const fetchDefaults = (band) => api.get("/admin/placement-reports/defaults", { params: { band } }).then((res) => res.data.content);

  const startNew = async () => {
    setBusy("defaults");
    try {
      const content = await fetchDefaults(startBand);
      setDraft(content);
      setActiveId("new");
      setDirty(true);
    } catch (e) {
      toast?.error?.(errorText(e, "Couldn't load the default wording"));
    } finally {
      setBusy("");
    }
  };

  const update = (path, value) => {
    setDirty(true);
    setDraft((current) => {
      const next = structuredClone(current);
      let node = next;
      for (let i = 0; i < path.length - 1; i += 1) node = node[path[i]];
      node[path[path.length - 1]] = value;
      return next;
    });
  };

  const changeBand = async (band) => {
    const useDefaults = await confirmModal(
      `Use the default wording for ${band}? OK replaces the level name, description, “What you can do now” and the start and goal lines in both languages. Strengths, focus areas, the rhythm and notes stay. Cancel changes only the band and keeps your wording.`
    );
    if (!useDefaults) {
      update(["band"], band);
      return;
    }
    try {
      const defaults = await fetchDefaults(band);
      setDirty(true);
      setDraft((current) => {
        const next = structuredClone(current);
        next.band = band;
        for (const lang of ["en", "ar"]) {
          for (const key of REPLACED_ON_BAND_CHANGE) next[lang][key] = defaults[lang][key];
        }
        return next;
      });
    } catch (e) {
      toast?.error?.(errorText(e, "Couldn't load the default wording"));
    }
  };

  const addPhrase = (kind, phrase) => {
    setDirty(true);
    setDraft((current) => {
      const next = structuredClone(current);
      for (const lang of ["en", "ar"]) {
        const list = next[lang][kind] || [];
        if (!list.includes(phrase[lang]) && list.length < LIST_LIMITS[kind]) list.push(phrase[lang]);
        next[lang][kind] = list;
      }
      return next;
    });
  };

  const save = async () => {
    setBusy("save");
    try {
      const res =
        activeId === "new"
          ? await api.post(`/admin/learners/${learnerId}/placement-reports`, { content: draft })
          : await api.put(`/admin/placement-reports/${activeId}`, { content: draft });
      await load(res.data.report.id);
      toast?.success?.(active?.status === "published" ? "Changes saved. The learner sees them now." : "Draft saved");
      return res.data.report.id;
    } catch (e) {
      toast?.error?.(errorText(e, "Couldn't save the report"));
      return null;
    } finally {
      setBusy("");
    }
  };

  const publish = async () => {
    const ok = await confirmModal(
      `Publish this report? ${data?.learner?.name || "The learner"} will see it on their dashboard, get a notification and an email, and can download it in English and Arabic.`
    );
    if (!ok) return;
    const id = dirty || activeId === "new" ? await save() : activeId;
    if (!id) return;
    setBusy("publish");
    try {
      await api.post(`/admin/placement-reports/${id}/publish`);
      await load(id);
      toast?.success?.("Published to the learner's account");
    } catch (e) {
      toast?.error?.(errorText(e, "Couldn't publish the report"));
    } finally {
      setBusy("");
    }
  };

  const unpublish = async () => {
    const ok = await confirmModal("Hide this report from the learner? It goes back to being a draft, and you can publish it again at any time.");
    if (!ok) return;
    setBusy("unpublish");
    try {
      await api.post(`/admin/placement-reports/${activeId}/unpublish`);
      await load(activeId);
    } catch (e) {
      toast?.error?.(errorText(e, "Couldn't hide the report"));
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (activeId === "new") {
      await load();
      return;
    }
    const ok = await confirmModal("Delete this draft for good? This can't be undone.");
    if (!ok) return;
    setBusy("delete");
    try {
      await api.delete(`/admin/placement-reports/${activeId}`);
      await load();
    } catch (e) {
      toast?.error?.(errorText(e, "Couldn't delete the draft"));
    } finally {
      setBusy("");
    }
  };

  if (checking || !isAdmin) return <AdminAccessFallback checking={checking} isAdmin={isAdmin} />;

  const previewReport = draft
    ? {
        ...(active || {}),
        band: draft.band,
        content: draft,
        learner: data?.learner,
        number: active?.number || "",
        publishedAt: active?.publishedAt || null,
        createdAt: active?.createdAt || new Date().toISOString(),
      }
    : null;
  const status = activeId === "new" ? "new" : active?.status;

  return (
    <div className="adm-admin-modern">
      <AdminDashboardHeader />
      <main className="pr-admin">
        <Link href="/admin/intake" className="pr-page__back">
          <ArrowLeft size={15} aria-hidden="true" /> Back to intake
        </Link>

        <div className="pr-admin__top">
          <div>
            <div className="pr-admin__kicker">PLACEMENT REPORT</div>
            <h1 className="pr-admin__title">{data?.learner?.name || "Learner"}</h1>
            <p className="pr-admin__meta">
              {data?.learner?.email}
              {data?.latestAssessment ? ` · Latest test: ${data.latestAssessment.cefr || "no level yet"}, ${fmtDate(data.latestAssessment.createdAt)}` : " · No placement test yet"}
            </p>
          </div>
          {status ? (
            <span className={`pr-admin__status pr-admin__status--${status}`}>
              {status === "published" ? "Published · the learner can see it" : status === "new" ? "New · not saved yet" : "Draft · not visible to the learner"}
            </span>
          ) : null}
        </div>

        {loadError ? <p className="pr-admin__error" role="alert">{loadError}</p> : null}

        {data?.reports?.length ? (
          <div className="pr-admin__history" role="group" aria-label="Reports for this learner">
            {data.reports.map((r) => (
              <button
                type="button"
                key={r.id}
                aria-pressed={r.id === activeId}
                onClick={() => {
                  setActiveId(r.id);
                  setDraft(r.content);
                  setDirty(false);
                }}
              >
                {r.number} · {r.band} · {r.status === "published" ? "published" : "draft"}
                <span>{fmtDate(r.publishedAt || r.updatedAt)}</span>
              </button>
            ))}
            {activeId !== "new" ? (
              <button type="button" onClick={startNew} disabled={busy === "defaults"}>
                <Plus size={14} aria-hidden="true" /> New report at {startBand}
              </button>
            ) : null}
          </div>
        ) : null}

        {!draft ? (
          data ? (
            <section className="pr-admin__card pr-admin__start">
              <h2>Start a report</h2>
              <p>Choose the learner’s band. The report fills in the default wording for that band in English and Arabic. You can change every line before you publish.</p>
              <div className="pr-admin__row">
                <label className="pr-admin__field pr-admin__field--inline">
                  <span>Band</span>
                  <select className="pr-admin__input" value={startBand} onChange={(e) => setStartBand(e.target.value)}>
                    {BANDS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </label>
                <button type="button" className="pr-download" onClick={startNew} disabled={busy === "defaults"}>
                  {busy === "defaults" ? <Loader2 size={16} className="adm-spin" aria-hidden="true" /> : null}
                  Start with default wording
                </button>
              </div>
            </section>
          ) : (
            <p className="pr-hint">Loading…</p>
          )
        ) : (
          <div className="pr-admin__layout">
            <div className="pr-admin__form">
              <section className="pr-admin__card">
                <h2>1. Level and skills</h2>
                <div className="pr-admin__grid">
                  <label className="pr-admin__field">
                    <span>Overall band</span>
                    <select className="pr-admin__input" value={draft.band} onChange={(e) => changeBand(e.target.value)}>
                      {BANDS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </label>
                  <Field label="Coach's name" value={draft.coachName} maxLength={80} onChange={(v) => update(["coachName"], v)} />
                </div>
                <div className="pr-admin__grid pr-admin__grid--skills">
                  {SKILLS.map((skill) => (
                    <label key={skill} className="pr-admin__field">
                      <span>{SHEET_COPY.en.skillNames[skill]}</span>
                      <select className="pr-admin__input" value={draft.skills?.[skill] || draft.band} onChange={(e) => update(["skills", skill], e.target.value)}>
                        {BANDS.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </section>

              <section className="pr-admin__card">
                <h2>2. Level wording</h2>
                <div className="pr-admin__bi">
                  <Field label="Level name · English" value={draft.en.levelName} maxLength={60} onChange={(v) => update(["en", "levelName"], v)} />
                  <Field label="اسم المستوى · العربية" dir="rtl" value={draft.ar.levelName} maxLength={60} onChange={(v) => update(["ar", "levelName"], v)} />
                  <Field label="Description · English" multiline value={draft.en.description} maxLength={500} onChange={(v) => update(["en", "description"], v)} />
                  <Field label="الوصف · العربية" dir="rtl" multiline value={draft.ar.description} maxLength={500} onChange={(v) => update(["ar", "description"], v)} />
                  <ListEditor label="What you can do now · English" items={draft.en.canDo} limit={LIST_LIMITS.canDo} placeholder="Add a line" onChange={(v) => update(["en", "canDo"], v)} />
                  <ListEditor label="ما يمكنك فعله الآن · العربية" dir="rtl" items={draft.ar.canDo} limit={LIST_LIMITS.canDo} placeholder="إضافة سطر" onChange={(v) => update(["ar", "canDo"], v)} />
                </div>
              </section>

              {[
                ["strengths", "3. Strengths", "Your strengths", "نقاط قوتك"],
                ["focus", "4. Focus next", "Focus next", "ما سنركز عليه"],
              ].map(([kind, heading, enLabel, arLabel]) => (
                <section key={kind} className="pr-admin__card">
                  <h2>{heading}</h2>
                  <p className="pr-hint">Tick a ready-made phrase to add it in both languages, or type your own.</p>
                  <div className="pr-admin__phrases">
                    {(data?.phrases?.[kind] || []).map((phrase) => {
                      const on = draft.en[kind]?.includes(phrase.en);
                      return (
                        <button type="button" key={phrase.id} aria-pressed={on} disabled={on} onClick={() => addPhrase(kind, phrase)}>
                          {on ? "✓ " : "+ "}
                          {phrase.en}
                        </button>
                      );
                    })}
                  </div>
                  <div className="pr-admin__bi">
                    <ListEditor label={`${enLabel} · English`} items={draft.en[kind]} limit={LIST_LIMITS[kind]} placeholder="Add a line" onChange={(v) => update(["en", kind], v)} />
                    <ListEditor label={`${arLabel} · العربية`} dir="rtl" items={draft.ar[kind]} limit={LIST_LIMITS[kind]} placeholder="إضافة سطر" onChange={(v) => update(["ar", kind], v)} />
                  </div>
                </section>
              ))}

              <section className="pr-admin__card">
                <h2>5. Learning path and note</h2>
                <div className="pr-admin__bi">
                  <Field label="Start · English" value={draft.en.start} maxLength={120} onChange={(v) => update(["en", "start"], v)} />
                  <Field label="البداية · العربية" dir="rtl" value={draft.ar.start} maxLength={120} onChange={(v) => update(["ar", "start"], v)} />
                  <Field label="Practise · English" value={draft.en.practise} maxLength={120} onChange={(v) => update(["en", "practise"], v)} />
                  <Field label="التمرين · العربية" dir="rtl" value={draft.ar.practise} maxLength={120} onChange={(v) => update(["ar", "practise"], v)} />
                  <Field label="Goal · English" value={draft.en.goal} maxLength={120} onChange={(v) => update(["en", "goal"], v)} />
                  <Field label="الهدف · العربية" dir="rtl" value={draft.ar.goal} maxLength={120} onChange={(v) => update(["ar", "goal"], v)} />
                  <Field label="Coach's note · English (optional)" multiline value={draft.en.note} maxLength={600} onChange={(v) => update(["en", "note"], v)} />
                  <Field label="ملاحظة المدرّب · العربية (اختياري)" dir="rtl" multiline value={draft.ar.note} maxLength={600} onChange={(v) => update(["ar", "note"], v)} />
                </div>
              </section>
            </div>

            <aside className="pr-admin__preview">
              <div className="pr-admin__actions">
                <button type="button" className="pr-download" onClick={publish} disabled={!!busy || status === "published"}>
                  {busy === "publish" ? <Loader2 size={16} className="adm-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
                  {status === "published" ? "Published" : "Publish to learner"}
                </button>
                <button type="button" className="pr-admin__btn" onClick={save} disabled={!!busy || (!dirty && activeId !== "new")}>
                  {busy === "save" ? <Loader2 size={16} className="adm-spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
                  {status === "published" ? "Save changes" : "Save draft"}
                </button>
                {status === "published" ? (
                  <button type="button" className="pr-admin__btn" onClick={unpublish} disabled={!!busy}>
                    <EyeOff size={16} aria-hidden="true" /> Hide from learner
                  </button>
                ) : (
                  <button type="button" className="pr-admin__btn pr-admin__btn--danger" onClick={remove} disabled={!!busy}>
                    <Trash2 size={16} aria-hidden="true" /> {activeId === "new" ? "Discard" : "Delete draft"}
                  </button>
                )}
              </div>
              {dirty ? <p className="pr-hint">You have unsaved changes.</p> : null}
              <div className="pr-lang">
                <Eye size={16} aria-hidden="true" />
                <span id="pr-preview-label">Preview</span>
                <div className="pr-lang__group" role="group" aria-labelledby="pr-preview-label">
                  <button type="button" aria-pressed={previewLang === "en"} onClick={() => setPreviewLang("en")}>English</button>
                  <button type="button" aria-pressed={previewLang === "ar"} onClick={() => setPreviewLang("ar")} lang="ar">العربية</button>
                </div>
              </div>
              <ScaledSheet>
                <PlacementReportSheet report={previewReport} lang={previewLang} />
              </ScaledSheet>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
