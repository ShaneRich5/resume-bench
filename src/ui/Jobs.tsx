import { useMemo, useState } from "react";
import { buildAsk, checkSuggestion, readReply } from "../assist";
import { download, fileName } from "../files";
import { matchJob } from "../match";
import {
  JOB_STATUSES, STATUS_LABEL, addPick, applySuggestion, blockText, newResume, plainText, resolve, today, uid,
  type Job, type Resume, type Sent, type Suggestion, type Workspace,
} from "../model";
import { go } from "../route";
import { loadPdf, savePdf, update, useStore } from "../store";
import { Area, Choice, Field, copy, say } from "./bits";
import { Paper } from "./Paper";

const jobName = (j: Job) => [j.title, j.company].filter(Boolean).join(" at ") || "Untitled job";
const day = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");

export function Jobs({ id }: { id?: string }) {
  const { ws } = useStore();
  const job = ws.jobs.find((j) => j.id === id);
  const add = () => {
    const j: Job = { id: uid("j"), company: "", title: "", url: "", posting: "", deadline: "", status: "interested", resumeId: null, notes: "", createdAt: today(), asked: [], suggestions: [], gaps: [] };
    update((w) => void w.jobs.unshift(j));
    go("jobs", j.id);
  };
  return (
    <div className={job ? "jobs open" : "jobs"}>
      <nav aria-label="Jobs">
        <button type="button" className="main" onClick={add}>Add a job</button>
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
                    <span>{j.company}</span>
                    <small>{sent ? `Sent ${day(sent.date)}` : j.deadline ? `Due ${day(j.deadline)}` : ""}</small>
                  </a>
                );
              })}
            </section>
          ) : null;
        })}
      </nav>
      {job ? (
        <Detail key={job.id} job={job} ws={ws} />
      ) : (
        <div className="lead empty">
          <h1>{ws.jobs.length ? "Choose a job" : "Track the jobs you want"}</h1>
          <p>Paste a job post to see which of your accomplishments answer it, tailor a resume, and keep the exact copy you send.</p>
        </div>
      )}
    </div>
  );
}

function Detail({ job, ws }: { job: Job; ws: Workspace }) {
  const edit = (key: string | undefined, fn: (j: Job, w: Workspace) => void) => update((w) => fn(w.jobs.find((j) => j.id === job.id)!, w), key && `${key}-${job.id}`);
  const resume = ws.resumes.find((r) => r.id === job.resumeId);
  const sent = ws.sent.filter((s) => s.jobId === job.id);
  return (
    <div className="detail">
      <a className="back" href="#/jobs">All jobs</a>
      <h1>{jobName(job)}</h1>
      <div className="grid">
        <Field label="Job title" value={job.title} onChange={(v) => edit("t", (j) => void (j.title = v))} />
        <Field label="Company" value={job.company} onChange={(v) => edit("c", (j) => void (j.company = v))} />
        <Field label="Link" type="url" value={job.url} onChange={(v) => edit("u", (j) => void (j.url = v))} placeholder="https://" />
        <Field label="Apply by" type="date" value={job.deadline} onChange={(v) => edit(undefined, (j) => void (j.deadline = v))} />
        <Choice label="Status" value={job.status} onChange={(v) => edit(undefined, (j) => void (j.status = v))} options={JOB_STATUSES.map((s): [typeof s, string] => [s, STATUS_LABEL[s]])} />
        <ResumeChoice job={job} ws={ws} edit={edit} />
      </div>
      {/^https?:\/\//i.test(job.url) && <p><a href={job.url} target="_blank" rel="noopener noreferrer">Open the job post</a></p>}
      <details className="fold" open={!job.posting}>
        <summary>Job post</summary>
        <Area label="Text of the post" rows={8} value={job.posting} onChange={(v) => edit("p", (j) => void (j.posting = v))} placeholder="Paste the whole post here" hint="Kept here, because posts get taken down." />
      </details>
      {job.posting.trim() && <MatchView job={job} ws={ws} resume={resume} />}
      {job.posting.trim() && resume && <Assist job={job} ws={ws} resume={resume} edit={edit} />}
      <Send job={job} ws={ws} resume={resume} sent={sent} />
      <Area label="Notes" value={job.notes} onChange={(v) => edit("n", (j) => void (j.notes = v))} placeholder="Who you know there, questions to ask" />
      <button
        type="button"
        className="plain danger"
        onClick={() => {
          update((w) => {
            w.jobs = w.jobs.filter((j) => j.id !== job.id);
            w.sent = w.sent.filter((s) => s.jobId !== job.id);
          });
          go("jobs");
          say(sent.length ? "Job deleted, with its sent copy" : "Job deleted", true);
        }}
      >
        Delete this job
      </button>
    </div>
  );
}

function ResumeChoice({ job, ws, edit }: { job: Job; ws: Workspace; edit: (k: undefined, fn: (j: Job, w: Workspace) => void) => void }) {
  return (
    <Choice
      label="Resume"
      value={job.resumeId ?? ""}
      options={[["", "Choose one"], ["+", "Make a new copy for this job"], ...ws.resumes.map((r): [string, string] => [r.id, r.name || "Untitled"])]}
      onChange={(v) => {
        if (v !== "+") return edit(undefined, (j) => void (j.resumeId = v || null));
        edit(undefined, (j, w) => {
          const from = w.resumes.find((r) => r.id === job.resumeId) ?? w.resumes[0];
          const copy: Resume = from ? structuredClone(from) : newResume(w);
          copy.id = uid("r");
          copy.name = [job.company, job.title].filter(Boolean).join(", ") || "New job";
          copy.updatedAt = today();
          w.resumes.unshift(copy);
          j.resumeId = copy.id;
        });
        say("Made a copy for this job", true);
      }}
    />
  );
}

function MatchView({ job, ws, resume }: { job: Job; ws: Workspace; resume?: Resume }) {
  const m = useMemo(() => matchJob(ws, job, resume), [ws, job, resume]);
  const total = m.onResume.length + m.inLibrary.length + m.missing.length;
  const [open, setOpen] = useState<string | null>(null);
  const chosen = m.inLibrary.find((x) => x.term === open);
  return (
    <section className="match">
      <h2>What the post asks for</h2>
      {!total ? (
        <p className="hint">No skills or tools recognized in this post yet.</p>
      ) : (
        <>
          <div className="bar" role="img" aria-label={`${m.onResume.length} of ${total} terms are on this resume, ${m.inLibrary.length} more are in your accomplishments`}>
            <i className="on" style={{ flexGrow: m.onResume.length }} />
            <i className="lib" style={{ flexGrow: m.inLibrary.length }} />
            <i className="no" style={{ flexGrow: m.missing.length }} />
          </div>
          <dl>
            {resume && <div><dt>On this resume</dt><dd>{m.onResume.map((t) => <span className="term on" key={t}>{t}</span>)}{!m.onResume.length && <span className="dim">Nothing yet</span>}</dd></div>}
            {m.inLibrary.length > 0 && (
              <div>
                <dt>{resume ? "In your accomplishments, not on this resume" : "In your accomplishments"}</dt>
                <dd>
                  {m.inLibrary.map((x) => (
                    <button type="button" className="term lib" key={x.term} aria-expanded={open === x.term} onClick={() => setOpen(open === x.term ? null : x.term)}>{x.term}</button>
                  ))}
                </dd>
              </div>
            )}
            {m.missing.length > 0 && <div><dt>Not in anything you've written</dt><dd>{m.missing.map((t) => <span className="term no" key={t}>{t}</span>)}</dd></div>}
          </dl>
          {chosen && (
            <div className="spare">
              <p>Mentions {chosen.term}</p>
              {chosen.blocks.map((b) => {
                const on = resume?.sections.some((s) => s.type === "roles" && s.entries.some((e) => e.picks.some((p) => p.blockId === b.id)));
                return (
                  <button type="button" key={b.id} disabled={!resume || on} onClick={() => (update((w) => addPick(w, w.resumes.find((r) => r.id === resume!.id)!, b.id)), say("Added to the resume", true))}>
                    <span>{blockText(b)}</span>
                    <b>{on ? "On the resume, but doesn't say it" : resume ? "Add" : ""}</b>
                  </button>
                );
              })}
            </div>
          )}
          <p className="hint">This only compares words. If something is missing but true of you, <a href="#/blocks">write it down</a>.</p>
        </>
      )}
    </section>
  );
}

function Assist({ job, ws, resume, edit }: { job: Job; ws: Workspace; resume: Resume; edit: (k: string | undefined, fn: (j: Job, w: Workspace) => void) => void }) {
  const [step, setStep] = useState<"idle" | "ask">("idle");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const ask = useMemo(() => (step === "ask" ? buildAsk(ws, job, resume) : null), [step, ws, job.posting, resume]);
  const open = job.suggestions.filter((s) => s.state === "open");
  const done = job.suggestions.length - open.length;

  const read = () => {
    try {
      const r = readReply(reply, job.asked, ws);
      edit(undefined, (j) => {
        j.suggestions = r.suggestions;
        j.gaps = r.gaps;
      });
      setReply("");
      setError("");
      setStep("idle");
      const n = `${r.suggestions.length} suggestion${r.suggestions.length === 1 ? "" : "s"}`;
      say(r.skipped ? `Read ${n}. Skipped ${r.skipped} that didn't match anything you've written.` : `Read ${n}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="assist">
      <h2>Suggestions</h2>
      {open.map((s) => (
        <SuggestionRow key={s.id} s={s} ws={ws} job={job} resume={resume} edit={edit} />
      ))}
      {job.gaps.length > 0 && (
        <div className="gaps">
          <h3>Gaps nothing here supports</h3>
          <ul>{job.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
        </div>
      )}
      {!open.length && done > 0 && <p className="hint">Every suggestion is decided.</p>}
      {step === "idle" ? (
        <div className="buttons">
          <button type="button" onClick={() => setStep("ask")}>{job.suggestions.length ? "Ask again" : "Get suggestions from a chatbot"}</button>
        </div>
      ) : (
        <div className="steps">
          <p>Copy this request into ChatGPT, Claude, Gemini or any other chatbot, then paste its reply below. Your name and contact details are not in it.</p>
          <details><summary>Read the request</summary><pre>{ask!.prompt}</pre></details>
          <button type="button" className="main" onClick={() => (edit(undefined, (j) => void (j.asked = ask!.asked)), void copy(ask!.prompt, "Request copied"))}>Copy the request</button>
          <Area label="The chatbot's reply" value={reply} rows={4} onChange={setReply} placeholder="Paste the whole reply" />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="ends">
            <button type="button" className="plain" onClick={() => (setStep("idle"), setError(""))}>Cancel</button>
            <button type="button" className="main" disabled={!reply.trim() || !job.asked.length} onClick={read}>Read the reply</button>
          </div>
        </div>
      )}
    </section>
  );
}

const WHAT: Record<Suggestion["type"], string> = { reword: "Reword", add: "Add to this resume", remove: "Take off this resume", summary: "New summary" };

function SuggestionRow({ s, ws, job, resume, edit }: { s: Suggestion; ws: Workspace; job: Job; resume: Resume; edit: (k: string | undefined, fn: (j: Job, w: Workspace) => void) => void }) {
  const block = ws.blocks.find((b) => b.id === s.blockId);
  const pick = resume.sections.flatMap((x) => (x.type === "roles" ? x.entries.flatMap((e) => e.picks) : [])).find((p) => p.blockId === s.blockId);
  const flags = checkSuggestion(ws, s);
  if (s.type !== "summary" && !block) return null;
  const now = s.type === "summary" ? resume.summary : blockText(block!, pick?.wordingId);
  const editable = s.type === "reword" || s.type === "summary";
  const mine = (j: Job) => j.suggestions.find((x) => x.id === s.id)!;
  return (
    <article className="suggestion">
      <h3>{WHAT[s.type]}</h3>
      {now && <p className={editable ? "was" : "now"}>{now}</p>}
      {editable && <Area quiet label="Suggested text" value={s.text ?? ""} onChange={(v) => edit(`s${s.id}`, (j) => void (mine(j).text = v))} />}
      {s.reason && <p className="dim">{s.reason}</p>}
      {flags.length > 0 && (
        <p className="error">
          Your facts don't mention <b>{flags.join(", ")}</b>. Edit the line, or add it to the facts if it's true.
        </p>
      )}
      <div className="ends">
        <button type="button" onClick={() => (edit(undefined, (j) => void (mine(j).state = "rejected")), say("Skipped", true))}>Skip</button>
        <button
          type="button"
          className={flags.length ? "" : "main"}
          onClick={() => {
            edit(undefined, (j, w) => {
              mine(j).state = "accepted";
              applySuggestion(w, w.resumes.find((r) => r.id === resume.id)!, s);
            });
            say(`Changed on ${resume.name || "the resume"}`, true);
          }}
        >
          {flags.length ? "Use it anyway" : "Use it"}
        </button>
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
  const save = async (s: Sent) => download(fileName(s.doc.name || "Resume", job.company, "Resume") + ".pdf", await getPdf(s));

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
      download(fileName(doc.name || "Resume", job.company, "Resume") + ".pdf", blob);
      say("Saved the exact copy and downloaded its PDF", true);
    } catch (e) {
      console.error(e);
      say("The PDF couldn't be made, so nothing was saved. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="send">
      <h2>What you sent</h2>
      {sent.map((s) => (
        <div className="sent" key={s.id}>
          <div className="grow">
            <b>{s.resumeName || "Resume"}</b>
            <span className="dim">Sent {day(s.date)}. Locked, so later edits don't change it.</span>
          </div>
          <button type="button" aria-expanded={view === s.id} onClick={() => setView(view === s.id ? null : s.id)}>{view === s.id ? "Close" : "View"}</button>
          <button type="button" onClick={() => void copy(plainText(s.doc), "Copied as plain text")}>Copy text</button>
          <button type="button" onClick={() => void save(s)}>PDF</button>
          {view === s.id && <div className="mat small"><Paper doc={s.doc} /></div>}
        </div>
      ))}
      {resume ? (
        <div className="buttons">
          <button type="button" className={sent.length ? "" : "main"} disabled={busy} onClick={() => void record()}>{busy ? "Making the PDF" : sent.length ? "Record another copy as sent" : "Record as sent"}</button>
          <a href={`#/resumes/${resume.id}`}>Edit {resume.name || "the resume"}</a>
        </div>
      ) : (
        <p className="hint">Choose a resume above. When you apply, the exact copy is locked here.</p>
      )}
    </section>
  );
}
