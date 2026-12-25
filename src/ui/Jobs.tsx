import { useMemo, useState } from "react";
import { buildAsk, checkSuggestion, readReply } from "../assist";
import { download, fileName } from "../files";
import { matchJob } from "../match";
import {
  JOB_STATUSES, STATUS_LABEL, addPick, applySuggestion, blockText, newResume, pickedIds, plainText, resolve, today, uid,
  type Job, type Resume, type Sent, type Suggestion, type Workspace,
} from "../model";
import { go } from "../route";
import { loadPdf, savePdf, update, useStore } from "../store";
import { Area, Choice, Field, Icon, Menu, copy, say } from "./bits";
import { Page } from "./Page";
import { Paper } from "./Paper";

const day = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "");
type Edit = (key: string | undefined, fn: (j: Job, w: Workspace) => void) => void;

export function Jobs({ id }: { id?: string }) {
  const { ws } = useStore();
  const job = ws.jobs.find((j) => j.id === id);
  const resume = job && ws.resumes.find((r) => r.id === job.resumeId);
  const [hot, setHot] = useState<string | null>(null);
  const add = () => {
    const j: Job = { id: uid("j"), company: "", title: "", url: "", posting: "", deadline: "", status: "interested", resumeId: null, notes: "", createdAt: today(), asked: [], suggestions: [], gaps: [] };
    update((w) => void w.jobs.unshift(j));
    go("jobs", j.id);
  };
  return (
    <div className="jobs" data-open={job ? "" : undefined} data-page={resume ? "" : undefined}>
      <nav aria-label="Jobs">
        <button type="button" onClick={add}><Icon name="plus" /> Add a job</button>
        {JOB_STATUSES.map((s) => {
          const list = ws.jobs.filter((j) => j.status === s);
          return list.length ? (
            <section key={s}>
              <h2>{STATUS_LABEL[s]}</h2>
              {list.map((j) => {
                const sent = ws.sent.filter((x) => x.jobId === j.id).at(-1);
                return (
                  <a key={j.id} href={`#/jobs/${j.id}`} aria-current={j.id === id ? "page" : undefined}>
                    <b>{j.title || "Untitled job"}</b>
                    <span>{[j.company, sent ? `sent ${day(sent.date)}` : j.deadline && `due ${day(j.deadline)}`].filter(Boolean).join(", ")}</span>
                  </a>
                );
              })}
            </section>
          ) : null;
        })}
      </nav>
      {job ? (
        <Detail key={job.id} job={job} ws={ws} resume={resume} setHot={setHot} />
      ) : (
        <div className="lead empty">
          <h1>{ws.jobs.length ? "Choose a job" : "Track the jobs you want"}</h1>
          <p>Paste a job post to see which of your accomplishments answer it, tailor a resume beside it, and keep the exact copy you send.</p>
        </div>
      )}
      {resume && <Page key={resume.id} ws={ws} resume={resume} company={job.company} hot={hot} onHot={setHot} onPick={(b) => (go("resumes", resume.id), setTimeout(() => document.querySelector<HTMLElement>(`[data-block="${b}"] .text`)?.click(), 80))} />}
    </div>
  );
}

function Detail({ job, ws, resume, setHot }: { job: Job; ws: Workspace; resume?: Resume; setHot: (id: string | null) => void }) {
  const edit: Edit = (key, fn) => update((w) => fn(w.jobs.find((j) => j.id === job.id)!, w), key && `${key}-${job.id}`);
  const sent = ws.sent.filter((s) => s.jobId === job.id);
  const [reading, setReading] = useState(!job.posting);
  const remove = () => {
    update((w) => {
      w.jobs = w.jobs.filter((j) => j.id !== job.id);
      w.sent = w.sent.filter((s) => s.jobId !== job.id);
    });
    go("jobs");
    say(sent.length ? "Job deleted, with its sent copy" : "Job deleted", true);
  };
  const tailor = () => {
    edit(undefined, (j, w) => {
      const from = w.resumes.find((r) => r.id === job.resumeId) ?? w.resumes[0];
      const c: Resume = from ? structuredClone(from) : newResume(w);
      c.id = uid("r");
      c.name = [job.company, job.title].filter(Boolean).join(", ") || "New job";
      c.updatedAt = today();
      w.resumes.unshift(c);
      j.resumeId = c.id;
    });
    say("Made a copy for this job", true);
  };
  return (
    <div className="detail">
      <a className="back" href="#/jobs"><Icon name="back" /> All jobs</a>
      <header>
        <div className="titlebar">
          <Field bare className="title" label="Job title" value={job.title} placeholder="Job title" onChange={(v) => edit("t", (j) => void (j.title = v))} />
          <Menu label="Job options" items={[/^https?:\/\//i.test(job.url) && { label: "Open the job post", onClick: () => void window.open(job.url, "_blank", "noopener") }, { label: "Delete job", onClick: remove, danger: true }]} />
        </div>
        <Field bare className="subtitle" label="Company" value={job.company} placeholder="Company" onChange={(v) => edit("c", (j) => void (j.company = v))} />
        <div className="facts">
          <Choice label="Status" value={job.status} onChange={(v) => edit(undefined, (j) => void (j.status = v))} options={JOB_STATUSES.map((s): [typeof s, string] => [s, STATUS_LABEL[s]])} />
          <Field label="Apply by" type="date" value={job.deadline} onChange={(v) => edit(undefined, (j) => void (j.deadline = v))} />
          <Field label="Link" type="url" value={job.url} onChange={(v) => edit("u", (j) => void (j.url = v))} placeholder="https://" />
          <Choice
            label="Resume"
            value={job.resumeId ?? ""}
            options={[["", "Choose one"], ["+", "New copy for this job"], ...ws.resumes.map((r): [string, string] => [r.id, r.name || "Untitled"])]}
            onChange={(v) => (v === "+" ? tailor() : edit(undefined, (j) => void (j.resumeId = v || null)))}
          />
        </div>
      </header>

      <section>
        <div className="head">
          <h2>Job post</h2>
          {job.posting && <button type="button" className="ghost" onClick={() => setReading(!reading)}>{reading ? "Done" : "Read or edit"}</button>}
        </div>
        {reading ? (
          <Area className="unlabeled" label="Text of the post" rows={7} value={job.posting} onChange={(v) => edit("p", (j) => void (j.posting = v))} placeholder="Paste the whole post here" hint="Kept here, because posts get taken down." />
        ) : (
          <p className="excerpt">{job.posting}</p>
        )}
      </section>
      {job.posting.trim() && <MatchView job={job} ws={ws} resume={resume} setHot={setHot} />}
      {job.posting.trim() && resume && <Assist job={job} ws={ws} resume={resume} edit={edit} setHot={setHot} />}
      <Send job={job} ws={ws} resume={resume} sent={sent} />
      <Area label="Notes" value={job.notes} rows={2} onChange={(v) => edit("n", (j) => void (j.notes = v))} placeholder="Who you know there, questions to ask" />
    </div>
  );
}

function MatchView({ job, ws, resume, setHot }: { job: Job; ws: Workspace; resume?: Resume; setHot: (id: string | null) => void }) {
  const m = useMemo(() => matchJob(ws, job, resume), [ws, job, resume]);
  const total = m.onResume.length + m.inLibrary.length + m.missing.length;
  const [open, setOpen] = useState<string | null>(null);
  const chosen = m.inLibrary.find((x) => x.term === open);
  const on = pickedIds(resume);
  if (!total) return null;
  return (
    <section data-tour="match">
      <div className="head">
        <h2>What it asks for</h2>
        {resume && <span>{m.onResume.length} of {total} on this resume</span>}
      </div>
      <div className="bar" aria-hidden>
        <i className="on" style={{ flexGrow: m.onResume.length }} />
        <i className="lib" style={{ flexGrow: m.inLibrary.length }} />
        <i className="no" style={{ flexGrow: m.missing.length }} />
      </div>
      <dl className="terms">
        {m.onResume.length > 0 && <div><dt>On the resume</dt><dd>{m.onResume.map((t) => <span className="on" key={t}>{t}</span>)}</dd></div>}
        {m.inLibrary.length > 0 && (
          <div>
            <dt>{resume ? "Written, but left off" : "In your accomplishments"}</dt>
            <dd>{m.inLibrary.map((x) => <button type="button" className="lib" key={x.term} aria-expanded={open === x.term} onClick={() => setOpen(open === x.term ? null : x.term)}>{x.term}</button>)}</dd>
          </div>
        )}
        {m.missing.length > 0 && <div><dt>Nowhere yet</dt><dd>{m.missing.map((t) => <span className="no" key={t}>{t}</span>)}</dd></div>}
      </dl>
      {chosen && (
        <div className="matches">
          {chosen.blocks.map((b) => (
            <button
              type="button"
              key={b.id}
              disabled={!resume || on.has(b.id)}
              onMouseEnter={() => setHot(b.id)}
              onMouseLeave={() => setHot(null)}
              onClick={() => (update((w) => addPick(w, w.resumes.find((r) => r.id === resume!.id)!, b.id)), setHot(b.id), say("Added to the resume", true))}
            >
              <span>{blockText(b)}</span>
              <b>{on.has(b.id) ? `On it, but doesn't say "${chosen.term}"` : resume ? "Add" : ""}</b>
            </button>
          ))}
        </div>
      )}
      <p className="aside">This only compares words. If something is missing but true of you, <a href="#/blocks">write it down</a>.</p>
    </section>
  );
}

function Assist({ job, ws, resume, edit, setHot }: { job: Job; ws: Workspace; resume: Resume; edit: Edit; setHot: (id: string | null) => void }) {
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const ask = useMemo(() => (asking ? buildAsk(ws, job, resume) : null), [asking, ws, job.posting, resume]);
  const open = job.suggestions.filter((s) => s.state === "open");
  const firstFlag = open.find((s) => checkSuggestion(ws, s).length);
  const read = () => {
    try {
      const r = readReply(reply, job.asked, ws);
      edit(undefined, (j) => {
        j.suggestions = r.suggestions;
        j.gaps = r.gaps;
      });
      setReply("");
      setError("");
      setAsking(false);
      const n = `${r.suggestions.length} suggestion${r.suggestions.length === 1 ? "" : "s"}`;
      say(r.skipped ? `Read ${n}. Skipped ${r.skipped} that didn't match anything you've written.` : `Read ${n}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <section>
      <div className="head">
        <h2>Suggestions</h2>
        {!asking && <button type="button" className="ghost" onClick={() => setAsking(true)}>{job.suggestions.length ? "Ask again" : "Ask a chatbot"}</button>}
      </div>
      {asking && (
        <div className="steps">
          <p>Copy this request into ChatGPT, Claude, Gemini or any other chatbot, then paste its reply below. Your name and contact details are not in it.</p>
          <div className="buttons">
            <button type="button" className="main" onClick={() => (edit(undefined, (j) => void (j.asked = ask!.asked)), void copy(ask!.prompt, "Request copied"))}>Copy the request</button>
          </div>
          <details><summary>Read the request first</summary><pre>{ask!.prompt}</pre></details>
          <Area label="The chatbot's reply" value={reply} rows={3} onChange={setReply} placeholder="Paste the whole reply" />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="ends">
            <button type="button" className="ghost" onClick={() => (setAsking(false), setError(""))}>Cancel</button>
            <button type="button" className="main" disabled={!reply.trim() || !job.asked.length} onClick={read}>Read the reply</button>
          </div>
        </div>
      )}
      {open.map((s) => <SuggestionRow key={s.id} s={s} ws={ws} resume={resume} edit={edit} setHot={setHot} tour={s === firstFlag} />)}
      {!open.length && !asking && <p className="aside">{job.suggestions.length ? "Every suggestion is decided." : "Any chatbot can suggest changes. You copy a request, paste the reply, and choose what to use."}</p>}
      {job.gaps.length > 0 && <p className="aside">Nothing you've written supports: {job.gaps.join("; ")}.</p>}
    </section>
  );
}

const WHAT: Record<Suggestion["type"], string> = { reword: "Reword", add: "Add", remove: "Take off", summary: "New summary" };

function SuggestionRow({ s, ws, resume, edit, setHot, tour }: { s: Suggestion; ws: Workspace; resume: Resume; edit: Edit; setHot: (id: string | null) => void; tour: boolean }) {
  const block = ws.blocks.find((b) => b.id === s.blockId);
  const pick = resume.sections.flatMap((x) => (x.type === "roles" ? x.entries.flatMap((e) => e.picks) : [])).find((p) => p.blockId === s.blockId);
  const flags = checkSuggestion(ws, s);
  if (s.type !== "summary" && !block) return null;
  const now = s.type === "summary" ? resume.summary : blockText(block!, pick?.wordingId);
  const editable = s.type === "reword" || s.type === "summary";
  const mine = (j: Job) => j.suggestions.find((x) => x.id === s.id)!;
  return (
    <article className="suggestion" data-tour={tour ? "flag" : undefined} onMouseEnter={() => s.blockId && setHot(s.blockId)} onMouseLeave={() => setHot(null)}>
      <h3>{WHAT[s.type]}</h3>
      <div className="grow">
        {now && <p className={editable ? "was" : undefined}>{now}</p>}
        {editable && <Area className="unlabeled" label="Suggested text" value={s.text ?? ""} onChange={(v) => edit(`s${s.id}`, (j) => void (mine(j).text = v))} />}
        {flags.length > 0 ? (
          <p className="error">Your facts don't mention <b>{flags.join(", ")}</b>. Edit the line, or add it to the facts if it's true.</p>
        ) : (
          s.reason && <p className="aside">{s.reason}</p>
        )}
        <div className="buttons">
          <button
            type="button"
            className={flags.length ? "" : "main"}
            onClick={() => {
              edit(undefined, (j, w) => {
                mine(j).state = "accepted";
                applySuggestion(w, w.resumes.find((r) => r.id === resume.id)!, s);
              });
              if (s.blockId) {
                setHot(s.blockId);
                setTimeout(() => setHot(null), 1800);
              }
              say("Changed on the resume", true);
            }}
          >
            {flags.length ? "Use it anyway" : "Use it"}
          </button>
          <button type="button" className="ghost" onClick={() => (edit(undefined, (j) => void (mine(j).state = "rejected")), say("Skipped", true))}>Skip</button>
        </div>
      </div>
    </article>
  );
}

function Send({ job, ws, resume, sent }: { job: Job; ws: Workspace; resume?: Resume; sent: Sent[] }) {
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<string | null>(null);
  const getPdf = async (s: Sent) => {
    const kept = await loadPdf(s.id);
    return kept ? new Blob([kept as Uint8Array<ArrayBuffer>], { type: "application/pdf" }) : (await (await import("../pdf")).makePdf(s.doc)).blob;
  };
  const name = (who: string) => fileName(who || "Resume", job.company, "Resume") + ".pdf";
  const record = async () => {
    if (!resume) return;
    setBusy(true);
    try {
      const doc = resolve(ws, resume);
      const { blob } = await (await import("../pdf")).makePdf(doc);
      const s: Sent = { id: uid("x"), jobId: job.id, resumeName: resume.name, date: today(), doc };
      await savePdf(s.id, blob);
      update((w) => {
        w.sent.push(s);
        const j = w.jobs.find((x) => x.id === job.id)!;
        if (j.status === "interested") j.status = "applied";
      });
      download(name(doc.name), blob);
      say("Saved the exact copy and downloaded its PDF", true);
    } catch (e) {
      console.error(e);
      say("The PDF couldn't be made, so nothing was saved. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section data-tour="send">
      <div className="head"><h2>What you sent</h2></div>
      {sent.map((s) => (
        <div className="sent" key={s.id}>
          <Icon name="lock" />
          <div className="grow">
            <b>{s.resumeName || "Resume"}</b>
            <span>Sent {day(s.date)}. Later edits don't change it.</span>
          </div>
          <button type="button" className="ghost" aria-expanded={view === s.id} onClick={() => setView(view === s.id ? null : s.id)}>{view === s.id ? "Close" : "View"}</button>
          <button type="button" className="ghost" onClick={() => void getPdf(s).then((b) => download(name(s.doc.name), b))}>PDF</button>
          <button type="button" className="ghost" onClick={() => void copy(plainText(s.doc), "Copied as plain text")}>Text</button>
          {view === s.id && <div className="mat small"><Paper doc={s.doc} /></div>}
        </div>
      ))}
      {resume ? (
        <div className="buttons">
          <button type="button" className={sent.length ? "" : "main"} disabled={busy} onClick={() => void record()}>{busy ? "Making the PDF" : sent.length ? "Record another copy" : "Record as sent"}</button>
          {!sent.length && <span className="aside">Locks this exact resume and downloads its PDF.</span>}
        </div>
      ) : (
        <p className="aside">Choose a resume above. When you apply, the exact copy is locked here.</p>
      )}
    </section>
  );
}
