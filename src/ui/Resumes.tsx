import { useRef, useState, type ReactNode } from "react";
import {
  KIND_LABEL, ROLE_KINDS, addPick, blockText, dates, newResume, pickedIds, removePick, today, uid,
  type LinesSection, type Resume, type RolesSection, type Section, type Workspace,
} from "../model";
import { go, showSide, useSide } from "../route";
import { update, useStore } from "../store";
import { Area, Field, Icon, IconButton, Menu, QuickAdd, Sortable, say, useGlide } from "./bits";
import { BlockEditor, addBlock, addLabel } from "./Block";
import { Page } from "./Page";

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
      <div className="scroll">
        <div className="column lead">
          <h1>No resumes yet</h1>
          <p>{ws.blocks.length ? "Your first one starts with everything you've written. Untick what doesn't fit the job." : "Add a few accomplishments first, then come back to put them on a page."}</p>
          <div className="buttons">
            <button type="button" className="main" onClick={ws.blocks.length ? create : () => go("blocks")}>{ws.blocks.length ? "Make a resume" : "Add accomplishments"}</button>
          </div>
        </div>
      </div>
    );
  return <Editor key={resume.id} resume={resume} ws={ws} create={create} />;
}

function Editor({ resume, ws, create }: { resume: Resume; ws: Workspace; create: () => void }) {
  const side = useSide();
  const [hot, setHot] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const pane = useRef<HTMLDivElement>(null);
  const glide = useGlide(pane);
  const edit = (key: string | undefined, fn: (r: Resume, w: Workspace) => void) =>
    update((w) => {
      const r = w.resumes.find((x) => x.id === resume.id)!;
      fn(r, w);
      r.updatedAt = today();
    }, key && `${key}-${resume.id}`);
  const jobs = ws.jobs.filter((j) => j.resumeId === resume.id);
  const used = pickedIds(resume);
  const at = (id: string) => (r: Resume) => r.sections.find((s) => s.id === id)!;

  // Clicking a line on the page opens it in the editor.
  const pick = (id: string) => {
    setOpen(id);
    showSide("edit");
    requestAnimationFrame(() => pane.current?.querySelector(`[data-block="${id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };

  const duplicate = () => {
    const c = structuredClone(resume);
    c.id = uid("r");
    c.name = `${resume.name} copy`;
    c.updatedAt = today();
    update((w) => void w.resumes.unshift(c));
    go("resumes", c.id);
    say("Copied. Rename it after the job you're applying for.");
  };
  const remove = () => {
    update((w) => {
      w.resumes = w.resumes.filter((r) => r.id !== resume.id);
      for (const j of w.jobs) if (j.resumeId === resume.id) j.resumeId = null;
    });
    go("resumes");
    say(`${resume.name || "Resume"} deleted. Sent copies are kept.`, true);
  };

  return (
    <div className="split" data-side={side}>
      <div className={`pane ${resume.look.font}`} ref={pane}>
        <div className="titlebar">
          <Field bare className="title" label="Name of this resume" value={resume.name} placeholder="Name this resume" onChange={(v) => edit("name", (r) => void (r.name = v))} />
          <Menu
            icon="down"
            className="picker"
            label="Switch resume"
            items={[
              ...ws.resumes.map((r) => {
                const j = ws.jobs.find((x) => x.resumeId === r.id);
                return { label: r.name || "Untitled", detail: j ? `For ${[j.title, j.company].filter(Boolean).join(" at ") || "untitled job"}` : "Not for a job yet", current: r.id === resume.id, onClick: () => go("resumes", r.id) };
              }),
              { label: "New resume", icon: "plus", onClick: create },
            ]}
          />
          <span className="grow" />
          <Menu label="Resume options" items={[{ label: "Duplicate", onClick: duplicate }, { label: "Delete", onClick: remove, danger: true }]} />
        </div>
        {jobs.length > 0 && (
          <p className="for">
            For {jobs.map((j, i) => <span key={j.id}>{i > 0 && ", "}<a href={`#/jobs/${j.id}`}>{[j.title, j.company].filter(Boolean).join(" at ") || "untitled job"}</a></span>)}
          </p>
        )}

        <Header ws={ws} resume={resume} edit={edit} />

        <Sortable className="sections" items={resume.sections} idOf={(s) => s.id} label={(s) => s.title || "section"} onMove={(next) => edit(undefined, (r) => void (r.sections = next))}>
          {(s, grip) => (
            <SectionBox
              section={s}
              count={s.type === "roles" ? tally(s, ws) : ""}
              grip={grip}
              edit={(key, fn) => edit(key && `${key}-${s.id}`, (r) => fn(at(s.id)(r)))}
              remove={() => (edit(undefined, (r) => void (r.sections = r.sections.filter((x) => x.id !== s.id))), say(`${s.title || "Section"} removed`, true))}
            >
              {s.type === "roles" ? (
                <Roles section={s} ws={ws} resume={resume} used={used} hot={hot} setHot={setHot} open={open} setOpen={setOpen} glide={glide} edit={(fn) => edit(undefined, (r, w) => fn(at(s.id)(r) as RolesSection, r, w))} />
              ) : (
                <Lines section={s} edit={(key, fn) => edit(key, (r) => fn(at(s.id)(r) as LinesSection))} />
              )}
            </SectionBox>
          )}
        </Sortable>

        <div className="more-sections">
          <span>Add a section</span>
          {ROLE_KINDS.filter((k) => ws.roles.some((r) => r.kind === k)).map((k) => (
            <button
              type="button"
              key={k}
              className="ghost"
              onClick={() =>
                edit(undefined, (r, w) => {
                  const have = new Set(r.sections.flatMap((s) => (s.type === "roles" ? s.entries.map((e) => e.roleId) : [])));
                  r.sections.push({ id: uid("s"), type: "roles", title: KIND_LABEL[k], hidden: false, entries: w.roles.filter((x) => x.kind === k && !have.has(x.id)).map((x) => ({ roleId: x.id, picks: [] })) });
                })
              }
            >
              {KIND_LABEL[k]}
            </button>
          ))}
          <button type="button" className="ghost" onClick={() => edit(undefined, (r) => void r.sections.push({ id: uid("s"), type: "lines", title: "Skills", hidden: false, lines: [{ id: uid("l"), label: "", text: "", hidden: false }] }))}>
            Skills
          </button>
        </div>
      </div>

      <Page ws={ws} resume={resume} company={jobs.length === 1 ? jobs[0]!.company : undefined} hot={hot} onHot={setHot} onPick={pick} />

      <div className="flip" role="group" aria-label="Show">
        <button type="button" aria-pressed={side === "edit"} onClick={() => showSide("edit")}>Edit</button>
        <button type="button" aria-pressed={side === "page"} onClick={() => showSide("page")}>Page</button>
      </div>
    </div>
  );
}

function Header({ ws, resume, edit }: { ws: Workspace; resume: Resume; edit: (key: string, fn: (r: Resume) => void) => void }) {
  const [open, setOpen] = useState(!ws.profile.name);
  return (
    <section className="who sheet">
      {open ? (
        <div className="who-form">
          <div className="pair">
            <Field label="Your name" value={ws.profile.name} onChange={(v) => update((w) => void (w.profile.name = v), "pname")} />
            <Field label="Headline" value={resume.headline} onChange={(v) => edit("headline", (r) => void (r.headline = v))} placeholder="Office Administrator" />
          </div>
          <Area label="Contact details, one per line" value={ws.profile.contact.join("\n")} rows={3} placeholder={"City, State\nyou@example.com\nlinkedin.com/in/you"} hint="Your name and contact details are shared by all your resumes." onChange={(v) => update((w) => void (w.profile.contact = v.split("\n")), "contact")} />
          <div className="ends"><button type="button" onClick={() => setOpen(false)}>Done</button></div>
        </div>
      ) : (
        <button type="button" className="who-line" onClick={() => setOpen(true)}>
          <b>{ws.profile.name || "Your name"}</b>
          {resume.headline && <span>{resume.headline}</span>}
          <small>{ws.profile.contact.filter(Boolean).map((c, i) => <span key={i}>{c}</span>)}{!ws.profile.contact.some(Boolean) && "Add contact details"}</small>
        </button>
      )}
      <Area className="print quiet unlabeled" label="Summary" value={resume.summary} onChange={(v) => edit("summary", (r) => void (r.summary = v))} placeholder="Add a summary in one or two sentences, or leave it out" />
    </section>
  );
}

/** How much of what's written for these roles is on the page. */
function tally(s: RolesSection, ws: Workspace) {
  const roles = new Set(s.entries.map((e) => e.roleId));
  const all = ws.blocks.filter((b) => roles.has(b.roleId) && blockText(b)).length;
  return all ? `${s.entries.reduce((n, e) => n + e.picks.length, 0)} of ${all} used` : "";
}

function SectionBox({ section, count, grip, edit, remove, children }: { section: Section; count: string; grip: ReactNode; edit: (key: string | undefined, fn: (s: Section) => void) => void; remove: () => void; children: ReactNode }) {
  return (
    <section className="section" data-hidden={section.hidden || undefined}>
      <header>
        <Field bare className="heading" label="Section title" value={section.title} placeholder="Section title" onChange={(v) => edit("title", (s) => void (s.title = v))} />
        <span className="n">{section.hidden ? "Hidden" : count}</span>
        <div className="on-hover">
          {grip}
          <IconButton icon={section.hidden ? "off" : "eye"} label={section.hidden ? "Show this section" : "Hide this section"} pressed={section.hidden} onClick={() => edit(undefined, (s) => void (s.hidden = !s.hidden))} />
          <Menu label={`${section.title || "Section"} options`} items={[{ label: "Remove section", onClick: remove, danger: true }]} />
        </div>
      </header>
      {children}
    </section>
  );
}

type RolesProps = {
  section: RolesSection; ws: Workspace; resume: Resume; used: Set<string>;
  hot: string | null; setHot: (id: string | null) => void; open: string | null; setOpen: (id: string | null) => void;
  edit: (fn: (s: RolesSection, r: Resume, w: Workspace) => void) => void; glide: () => void;
};

function Roles({ section, ws, resume, used, hot, setHot, open, setOpen, edit, glide }: RolesProps) {
  const here = new Set(section.entries.map((e) => e.roleId));
  const kinds = new Set(section.entries.map((e) => ws.roles.find((r) => r.id === e.roleId)?.kind));
  const others = ws.roles.filter((r) => !here.has(r.id) && (!kinds.size || kinds.has(r.kind) || section.title === KIND_LABEL[r.kind]));
  const firstSpare = ws.blocks.find((b) => !used.has(b.id) && blockText(b) && resume.sections.some((s) => s.type === "roles" && s.entries.some((e) => e.roleId === b.roleId)));

  const item = (roleId: string, blockId: string, wordingId: string | undefined, grip?: ReactNode) => {
    const block = ws.blocks.find((b) => b.id === blockId);
    if (!block) return null;
    const on = wordingId !== undefined;
    const toggle = () => {
      glide();
      edit((_, r, w) => (on ? removePick(r, blockId) : addPick(w, r, blockId)));
      setHot(on ? null : blockId);
      // The row is redrawn in its new place, so keep keyboard focus on it.
      if (document.activeElement?.closest(`[data-block="${blockId}"]`)) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-block="${blockId}"] input`)?.focus({ preventScroll: true }));
    };
    const text = blockText(block, wordingId);
    if (open === blockId && on)
      return (
        <div className="item open" data-block={blockId}>
          <BlockEditor
            block={block}
            ws={ws}
            close={() => setOpen(null)}
            use={{ resume, wordingId: wordingId!, choose: (w) => edit((s) => void (s.entries.flatMap((e) => e.picks).find((p) => p.blockId === blockId)!.wordingId = w)) }}
          />
        </div>
      );
    return (
      <div className="item" data-block={blockId} data-glide={blockId} data-on={on || undefined} data-hot={hot === blockId || undefined} data-tour={block === firstSpare ? "spare" : undefined} onMouseEnter={() => setHot(blockId)} onMouseLeave={() => setHot(null)}>
        <input
          type="checkbox"
          checked={on}
          aria-label={on ? `Take off: ${text}` : `Put on: ${text}`}
          onChange={toggle}
        />
        <button type="button" className="text" onClick={() => (on ? setOpen(blockId) : toggle())}>
          {text || <i>Empty</i>}
          {on && block.wordings.length > 1 && <small>{block.wordings.length} wordings</small>}
        </button>
        <div className="on-hover">{grip}</div>
      </div>
    );
  };

  return (
    <>
      <Sortable className="placed-list" items={section.entries} idOf={(e) => e.roleId} label={(e) => ws.roles.find((r) => r.id === e.roleId)?.title || "entry"} onMove={(next) => edit((s) => void (s.entries = next))}>
        {(entry, grip) => {
          const role = ws.roles.find((r) => r.id === entry.roleId);
          if (!role) return null;
          const spare = ws.blocks.filter((b) => b.roleId === role.id && !used.has(b.id) && blockText(b));
          return (
            <div className="placed">
              <div className="sheet">
                <header>
                  <div className="grow">
                    <b>{role.title || "Untitled"}</b>
                    {role.org && <span>{role.org}</span>}
                  </div>
                  <span className="n">{dates(role)}</span>
                  <div className="on-hover">
                    {grip}
                    <IconButton icon="x" label={`Take ${role.title || "this"} off this resume`} onClick={() => (edit((s) => void (s.entries = s.entries.filter((e) => e.roleId !== role.id))), say("Taken off this resume", true))} />
                  </div>
                </header>
                <Sortable className="items" items={entry.picks} idOf={(p) => p.blockId} label={(p) => blockText(ws.blocks.find((b) => b.id === p.blockId)!, p.wordingId).slice(0, 40)} onMove={(next) => edit((s) => void (s.entries.find((e) => e.roleId === role.id)!.picks = next))}>
                  {(p, g) => item(role.id, p.blockId, p.wordingId, g)}
                </Sortable>
                <div data-glide={`add-${role.id}`}>
                  <QuickAdd label={addLabel(role.kind)} onAdd={(t) => (glide(), addBlock(role.id, t, (w, id) => addPick(w, w.resumes.find((r) => r.id === resume.id)!, id)))} />
                </div>
              </div>
              {spare.length > 0 && <div className="left-off" role="group" aria-label="Left off this resume">{spare.map((b) => <div key={b.id}>{item(role.id, b.id, undefined)}</div>)}</div>}
            </div>
          );
        }}
      </Sortable>
      {others.length > 0 && (
        <div className="more-sections">
          {others.map((r) => (
            <button type="button" key={r.id} className="ghost" onClick={() => edit((s) => void s.entries.push({ roleId: r.id, picks: ws.blocks.filter((b) => b.roleId === r.id && !used.has(b.id)).map((b) => ({ blockId: b.id, wordingId: b.wordings[0]!.id })) }))}>
              <Icon name="plus" /> {[r.title, r.org].filter(Boolean).join(", ") || "Untitled"}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Lines({ section, edit }: { section: LinesSection; edit: (key: string | undefined, fn: (s: LinesSection) => void) => void }) {
  return (
    <div className="sheet lines-sheet">
      <Sortable className="lines" items={section.lines} idOf={(l) => l.id} label={(l) => l.label || "line"} onMove={(next) => edit(undefined, (s) => void (s.lines = next))}>
        {(l, grip) => (
          <div className="line-row" data-hidden={l.hidden || undefined}>
            <Field className="print quiet unlabeled" label="Label" value={l.label} placeholder="Tools" onChange={(v) => edit(`ll-${l.id}`, (s) => void (s.lines.find((x) => x.id === l.id)!.label = v))} />
            <Area className="print quiet unlabeled" label="Details" value={l.text} placeholder="Excel, Google Workspace" onChange={(v) => edit(`lt-${l.id}`, (s) => void (s.lines.find((x) => x.id === l.id)!.text = v))} />
            <div className="on-hover">
              {grip}
              <Menu
                label={`${l.label || "Line"} options`}
                items={[
                  { label: l.hidden ? "Show on this resume" : "Hide from this resume", onClick: () => edit(undefined, (s) => { const x = s.lines.find((y) => y.id === l.id)!; x.hidden = !x.hidden; }) },
                  { label: "Delete line", danger: true, onClick: () => (edit(undefined, (s) => void (s.lines = s.lines.filter((x) => x.id !== l.id))), say("Line deleted", true)) },
                ]}
              />
            </div>
          </div>
        )}
      </Sortable>
      <button type="button" className="ghost add-line" onClick={() => edit(undefined, (s) => void s.lines.push({ id: uid("l"), label: "", text: "", hidden: false }))}><Icon name="plus" /> Add a line</button>
    </div>
  );
}
