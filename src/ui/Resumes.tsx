import { useState, type ReactNode } from "react";
import {
  KIND_LABEL, ROLE_KINDS, addPick, blockText, dates, newResume, pickedIds, placeholders, plainText, resolve, today, uid,
  type LinesSection, type Resume, type RolesSection, type Section, type Workspace,
} from "../model";
import { download, fileName } from "../files";
import { go } from "../route";
import { update, useStore } from "../store";
import { Area, Choice, Field, Icon, IconButton, Sortable, copy, say } from "./bits";
import { Paper, usePdf } from "./Paper";

export function Resumes({ id }: { id?: string }) {
  const { ws } = useStore();
  const resume = ws.resumes.find((r) => r.id === id) ?? ws.resumes[0];

  const create = () => {
    const r = newResume(ws);
    update((w) => void w.resumes.unshift(r));
    go("resumes", r.id);
  };
  if (!resume)
    return (
      <div className="board">
        <div className="lead">
          <h1>No resumes yet</h1>
          <p>
            {ws.blocks.length
              ? "Your first one starts with everything you've written. Take out what doesn't fit the job."
              : "Add a few accomplishments first, then come back to put them on a page."}
          </p>
          <div className="buttons">
            <button type="button" className="main" onClick={ws.blocks.length ? create : () => go("blocks")}>
              {ws.blocks.length ? "Make a resume" : "Add accomplishments"}
            </button>
          </div>
        </div>
      </div>
    );
  return <Editor key={resume.id} resume={resume} ws={ws} create={create} />;
}

function Editor({ resume, ws, create }: { resume: Resume; ws: Workspace; create: () => void }) {
  const edit = (key: string | undefined, fn: (r: Resume, w: Workspace) => void) =>
    update((w) => {
      const r = w.resumes.find((x) => x.id === resume.id)!;
      fn(r, w);
      r.updatedAt = today();
    }, key && `${key}-${resume.id}`);
  const doc = resolve(ws, resume);
  const { made, failed, busy } = usePdf(doc);
  const left = placeholders(doc);
  const jobs = ws.jobs.filter((j) => j.resumeId === resume.id);
  const used = pickedIds(resume);
  const section = (id: string) => (r: Resume) => r.sections.find((s) => s.id === id)!;

  const save = () => {
    if (!made) return;
    download(fileName(doc.name || "Resume", jobs.length === 1 ? jobs[0]!.company : "", "Resume") + ".pdf", made.blob);
    say(left.length ? `Downloaded, with ${left.length} unfinished [note]${left.length > 1 ? "s" : ""} still in it` : "PDF downloaded");
  };

  return (
    <div className="split">
      <div className="pane">
        <div className="picker">
          <Choice label="Resume" value={resume.id} onChange={(v) => go("resumes", v)} options={ws.resumes.map((r): [string, string] => [r.id, r.name || "Untitled"])} />
          <button type="button" onClick={create}>New</button>
          <button
            type="button"
            onClick={() => {
              const c = structuredClone(resume);
              c.id = uid("r");
              c.name = `${resume.name} copy`;
              c.updatedAt = today();
              update((w) => void w.resumes.unshift(c));
              go("resumes", c.id);
              say("Copied. Rename it after the job you're applying for.");
            }}
          >
            Duplicate
          </button>
        </div>

        <details className="fold" open={!ws.profile.name}>
          <summary>Name, contact and headline</summary>
          <Field label="Name of this version" value={resume.name} onChange={(v) => edit("name", (r) => void (r.name = v))} hint="Only you see this." />
          <Field label="Your name" value={ws.profile.name} onChange={(v) => update((w) => void (w.profile.name = v), "pname")} hint="Shared by all your resumes." />
          <Area
            label="Contact details, one per line"
            value={ws.profile.contact.join("\n")}
            placeholder={"City, State\nyou@example.com\nlinkedin.com/in/you"}
            onChange={(v) => update((w) => void (w.profile.contact = v.split("\n")), "contact")}
          />
          <Field label="Headline" value={resume.headline} onChange={(v) => edit("headline", (r) => void (r.headline = v))} placeholder="Office Administrator" />
        </details>
        <Area label="Summary" value={resume.summary} onChange={(v) => edit("summary", (r) => void (r.summary = v))} placeholder="One or two sentences. Optional." />

        <Sortable className="sections" items={resume.sections} idOf={(s) => s.id} label={(s) => s.title || "section"} onMove={(next) => edit(undefined, (r) => void (r.sections = next))}>
          {(s, grip) => (
            <SectionBox
              section={s}
              grip={grip}
              edit={(key, fn) => edit(key && `${key}-${s.id}`, (r) => fn(section(s.id)(r)))}
              remove={() => {
                edit(undefined, (r) => void (r.sections = r.sections.filter((x) => x.id !== s.id)));
                say(`${s.title || "Section"} removed`, true);
              }}
            >
              {s.type === "roles" ? (
                <Roles section={s} ws={ws} used={used} edit={(fn) => edit(undefined, (r, w) => fn(section(s.id)(r) as RolesSection, r, w))} />
              ) : (
                <Lines section={s} edit={(key, fn) => edit(key, (r) => fn(section(s.id)(r) as LinesSection))} />
              )}
            </SectionBox>
          )}
        </Sortable>
        <AddSection
          add={(kind) =>
            edit(undefined, (r, w) => {
              if (kind === "lines") r.sections.push({ id: uid("s"), type: "lines", title: "Skills", hidden: false, lines: [{ id: uid("l"), label: "", text: "", hidden: false }] });
              else {
                const have = new Set(r.sections.flatMap((s) => (s.type === "roles" ? s.entries.map((e) => e.roleId) : [])));
                r.sections.push({ id: uid("s"), type: "roles", title: KIND_LABEL[kind], hidden: false, entries: w.roles.filter((x) => x.kind === kind && !have.has(x.id)).map((x) => ({ roleId: x.id, picks: [] })) });
              }
            })
          }
          kinds={ROLE_KINDS.filter((k) => ws.roles.some((r) => r.kind === k))}
        />
        <button
          type="button"
          className="plain danger"
          onClick={() => {
            update((w) => {
              w.resumes = w.resumes.filter((r) => r.id !== resume.id);
              for (const j of w.jobs) if (j.resumeId === resume.id) j.resumeId = null;
            });
            go("resumes");
            say(`${resume.name || "Resume"} deleted. Sent copies are kept.`, true);
          }}
        >
          Delete this resume
        </button>
      </div>

      <div className="mat">
        <div className="tools">
          <p className="count" role="status">
            {failed ? "The PDF couldn't be made. Reload the page and try again." : made ? <><b>{made.pages === 1 ? "Fits on 1 page" : `Runs to ${made.pages} pages`}</b>{left.length > 0 && <span> {left.length} [note]{left.length > 1 ? "s" : ""} to finish</span>}</> : "Checking the page count"}
          </p>
          <button type="button" onClick={() => void copy(plainText(doc), "Copied as plain text")}>Copy text</button>
          <button type="button" className="main" disabled={!made || busy} onClick={save}>Download PDF</button>
        </div>
        <Paper doc={doc} />
        <div className="look">
          <Choice label="Typeface" value={resume.look.font} onChange={(v) => edit(undefined, (r) => void (r.look.font = v))} options={[["sans", "Source Sans"], ["serif", "Source Serif"]]} />
          <Choice label="Text size" value={String(resume.look.size)} onChange={(v) => edit(undefined, (r) => void (r.look.size = Number(v)))} options={["9", "9.5", "10", "10.5", "11", "12"].map((n): [string, string] => [n, `${n} pt`])} />
          <Choice label="Paper" value={resume.look.paper} onChange={(v) => edit(undefined, (r) => void (r.look.paper = v))} options={[["LETTER", "US Letter"], ["A4", "A4"]]} />
        </div>
        {jobs.length > 0 && (
          <p className="for">
            For{" "}
            {jobs.map((j, i) => (
              <span key={j.id}>
                {i > 0 && ", "}
                <a href={`#/jobs/${j.id}`}>{[j.title, j.company].filter(Boolean).join(" at ") || "untitled job"}</a>
              </span>
            ))}
          </p>
        )}
      </div>
    </div>
  );
}

function SectionBox({ section, grip, edit, remove, children }: { section: Section; grip: ReactNode; edit: (key: string | undefined, fn: (s: Section) => void) => void; remove: () => void; children: ReactNode }) {
  return (
    <section className={section.hidden ? "section hidden" : "section"}>
      <header>
        {grip}
        <input aria-label="Section title" value={section.title} placeholder="Section title" onChange={(e) => edit("title", (s) => void (s.title = e.target.value))} />
        <IconButton icon={section.hidden ? "off" : "eye"} label={section.hidden ? "Show this section" : "Hide this section"} pressed={section.hidden} onClick={() => edit(undefined, (s) => void (s.hidden = !s.hidden))} />
        <IconButton icon="x" label="Remove this section" onClick={remove} />
      </header>
      {children}
    </section>
  );
}

function Roles({ section, ws, used, edit }: { section: RolesSection; ws: Workspace; used: Set<string>; edit: (fn: (s: RolesSection, r: Resume, w: Workspace) => void) => void }) {
  const [wording, setWording] = useState<string | null>(null);
  const here = new Set(section.entries.map((e) => e.roleId));
  const kinds = new Set(section.entries.map((e) => ws.roles.find((r) => r.id === e.roleId)?.kind));
  const others = ws.roles.filter((r) => !here.has(r.id) && (!kinds.size || kinds.has(r.kind) || section.title === KIND_LABEL[r.kind]));
  return (
    <>
      <Sortable items={section.entries} idOf={(e) => e.roleId} label={(e) => ws.roles.find((r) => r.id === e.roleId)?.title || "entry"} onMove={(next) => edit((s) => void (s.entries = next))}>
        {(entry, grip) => {
          const role = ws.roles.find((r) => r.id === entry.roleId);
          if (!role) return null;
          const spare = ws.blocks.filter((b) => b.roleId === role.id && !used.has(b.id) && blockText(b));
          return (
            <div className="placed">
              <header>
                {grip}
                <div className="grow">
                  <b>{role.title || "Untitled"}</b>
                  <span className="dim">{[role.org, dates(role)].filter(Boolean).join(", ")}</span>
                </div>
                <IconButton
                  icon="x"
                  label={`Take ${role.title || "this"} off this resume`}
                  onClick={() => {
                    edit((s) => void (s.entries = s.entries.filter((e) => e.roleId !== role.id)));
                    say("Taken off this resume", true);
                  }}
                />
              </header>
              <Sortable
                className="picks"
                items={entry.picks}
                idOf={(p) => p.blockId}
                label={(p) => blockText(ws.blocks.find((b) => b.id === p.blockId)!, p.wordingId).slice(0, 40)}
                onMove={(next) => edit((s) => void (s.entries.find((e) => e.roleId === role.id)!.picks = next))}
              >
                {(p, g) => {
                  const block = ws.blocks.find((b) => b.id === p.blockId);
                  if (!block) return null;
                  const many = block.wordings.length > 1;
                  return (
                    <div className="pick">
                      {g}
                      <div className="grow">
                        <span>{blockText(block, p.wordingId)}</span>
                        <button type="button" className="plain small" aria-expanded={wording === block.id} onClick={() => setWording(wording === block.id ? null : block.id)}>
                          {wording === block.id ? "Done" : many ? `${block.wordings.length} wordings` : "Reword"}
                        </button>
                        {wording === block.id && <Wordings blockId={block.id} wordingId={p.wordingId} ws={ws} choose={(w) => edit((s) => void (s.entries.flatMap((e) => e.picks).find((x) => x.blockId === block.id)!.wordingId = w))} />}
                      </div>
                      <IconButton icon="x" label="Take off this resume" onClick={() => edit((s) => { for (const e of s.entries) e.picks = e.picks.filter((x) => x.blockId !== block.id); })} />
                    </div>
                  );
                }}
              </Sortable>
              {spare.length > 0 && (
                <div className="spare">
                  <p>Not on this resume</p>
                  {spare.map((b) => (
                    <button type="button" key={b.id} onClick={() => edit((_, r, w) => addPick(w, r, b.id))}>
                      <span>{blockText(b)}</span>
                      <b>Add</b>
                    </button>
                  ))}
                </div>
              )}
              {!spare.length && !entry.picks.length && role.kind !== "education" && (
                <p className="hint">Nothing written for this yet. <a href="#/blocks">Add accomplishments</a></p>
              )}
            </div>
          );
        }}
      </Sortable>
      {others.length > 0 && (
        <div className="buttons">
          {others.map((r) => (
            <button type="button" key={r.id} className="add" onClick={() => edit((s) => void s.entries.push({ roleId: r.id, picks: ws.blocks.filter((b) => b.roleId === r.id && !used.has(b.id)).map((b) => ({ blockId: b.id, wordingId: b.wordings[0]!.id })) }))}>
              Add {[r.title, r.org].filter(Boolean).join(", ") || "untitled entry"}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Wordings({ blockId, wordingId, ws, choose }: { blockId: string; wordingId: string; ws: Workspace; choose: (id: string) => void }) {
  const block = ws.blocks.find((b) => b.id === blockId)!;
  return (
    <div className="wordings" role="radiogroup" aria-label="Wording for this resume">
      {block.wordings.map((w) => (
        <div key={w.id} className="option">
          <input type="radio" name={`w-${blockId}`} checked={w.id === wordingId} aria-label="Use this wording" onChange={() => choose(w.id)} />
          <Area quiet label="Wording" value={w.text} onChange={(v) => update((x) => void (x.blocks.find((b) => b.id === blockId)!.wordings.find((y) => y.id === w.id)!.text = v), `w${w.id}`)} />
        </div>
      ))}
      <button
        type="button"
        className="plain small"
        onClick={() => {
          const id = uid("w");
          update((x) => void x.blocks.find((b) => b.id === blockId)!.wordings.push({ id, text: blockText(block, wordingId) }));
          choose(id);
        }}
      >
        Write a version for this resume
      </button>
      <p className="hint">Editing a wording changes it on every resume that uses it. Copies you've sent stay as they were.</p>
    </div>
  );
}

function Lines({ section, edit }: { section: LinesSection; edit: (key: string | undefined, fn: (s: LinesSection) => void) => void }) {
  return (
    <>
      <Sortable className="lines" items={section.lines} idOf={(l) => l.id} label={(l) => l.label || "line"} onMove={(next) => edit(undefined, (s) => void (s.lines = next))}>
        {(l, grip) => (
          <div className={l.hidden ? "line hidden" : "line"}>
            {grip}
            <Field quiet label="Label" value={l.label} placeholder="Tools" onChange={(v) => edit(`ll-${l.id}`, (s) => void (s.lines.find((x) => x.id === l.id)!.label = v))} />
            <Area quiet rows={1} label="Details" value={l.text} placeholder="Excel, Google Workspace" onChange={(v) => edit(`lt-${l.id}`, (s) => void (s.lines.find((x) => x.id === l.id)!.text = v))} />
            <IconButton icon={l.hidden ? "off" : "eye"} label={l.hidden ? "Show this line" : "Hide this line"} pressed={l.hidden} onClick={() => edit(undefined, (s) => { const x = s.lines.find((y) => y.id === l.id)!; x.hidden = !x.hidden; })} />
            <IconButton icon="x" label="Delete this line" onClick={() => (edit(undefined, (s) => void (s.lines = s.lines.filter((x) => x.id !== l.id))), say("Line deleted", true))} />
          </div>
        )}
      </Sortable>
      <button type="button" className="add" onClick={() => edit(undefined, (s) => void s.lines.push({ id: uid("l"), label: "", text: "", hidden: false }))}>
        Add a line
      </button>
    </>
  );
}

function AddSection({ add, kinds }: { add: (k: (typeof ROLE_KINDS)[number] | "lines") => void; kinds: (typeof ROLE_KINDS)[number][] }) {
  return (
    <div className="buttons">
      <span className="dim">Add a section</span>
      {kinds.map((k) => (
        <button type="button" key={k} onClick={() => add(k)}>{KIND_LABEL[k]}</button>
      ))}
      <button type="button" onClick={() => add("lines")}>Skills or other lines</button>
    </div>
  );
}
