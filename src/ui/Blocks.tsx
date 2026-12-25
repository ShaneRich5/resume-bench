import { useMemo, useState } from "react";
import { KIND_LABEL, ROLE_KINDS, blockText, dates, uid, usedBy, type Block, type Role, type RoleKind } from "../model";
import { go } from "../route";
import { update, useStore } from "../store";
import { Field, Menu, QuickAdd, Sortable, say } from "./bits";
import { BlockEditor, addBlock, deleteBlock } from "./Block";

export function Blocks({ id: open }: { id?: string }) {
  const { ws } = useStore();
  const [find, setFind] = useState("");
  const [skill, setSkill] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const skills = useMemo(() => {
    const n = new Map<string, number>();
    for (const b of ws.blocks) for (const s of b.skills) n.set(s, (n.get(s) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s).slice(0, 14);
  }, [ws.blocks]);
  const q = find.trim().toLowerCase();
  const shown = (b: Block) => (!skill || b.skills.includes(skill)) && (!q || [b.facts, ...b.skills, ...b.wordings.map((w) => w.text)].join(" ").toLowerCase().includes(q));
  const filtering = !!q || !!skill;

  const addRole = (kind: RoleKind) => {
    const id = uid("p");
    update((w) => void w.roles.push({ id, kind, title: "", org: "", place: "", start: "", end: "" }));
    setRole(id);
  };

  return (
    <div className="scroll">
      <div className="column">
        <div className="lead">
          <h1>Accomplishments</h1>
          <p>Write each one once. Every resume picks from here.</p>
        </div>
        {ws.blocks.length > 4 && (
          <div className="filter">
            <Field className="unlabeled" label="Search" value={find} onChange={setFind} placeholder="Search" />
            <div className="chips" role="group" aria-label="Filter by skill">
              {skills.map((s) => <button type="button" key={s} aria-pressed={skill === s} onClick={() => setSkill(skill === s ? "" : s)}>{s}</button>)}
            </div>
          </div>
        )}
        {ROLE_KINDS.map((kind) => {
          const roles = ws.roles.filter((r) => r.kind === kind && (!filtering || ws.blocks.some((b) => b.roleId === r.id && shown(b))));
          if (!roles.length) return null;
          return (
            <section key={kind} className="kind">
              <h2>{KIND_LABEL[kind]}</h2>
              <Sortable items={roles} idOf={(r) => r.id} label={(r) => r.title || "entry"} onMove={(next) => update((w) => void (w.roles = [...w.roles.filter((r) => r.kind !== kind), ...next]))}>
                {(r, grip) => {
                  const blocks = ws.blocks.filter((b) => b.roleId === r.id);
                  return (
                    <article className="role">
                      <header>
                        <div className="grow">
                          <h3>{[r.title, r.org].filter(Boolean).join(", ") || "Untitled"}</h3>
                          <span>{[r.place, dates(r)].filter(Boolean).join(", ")}</span>
                        </div>
                        {!filtering && grip}
                        <Menu label={`${r.title || "Entry"} options`} items={[{ label: "Edit details", onClick: () => setRole(r.id) }, { label: "Delete", danger: true, onClick: () => removeRole(r, blocks.length) }]} />
                      </header>
                      {role === r.id && <RoleForm role={r} close={() => setRole(null)} />}
                      <div className="galley">
                        {blocks.filter(shown).map((b, i) =>
                          open === b.id ? (
                            <div className="strip open" key={b.id}>
                              <BlockEditor block={b} ws={ws} close={() => go("blocks")} foot={<button type="button" className="ghost danger" onClick={() => (deleteBlock(b.id), go("blocks"))}>Delete</button>} />
                            </div>
                          ) : (
                            <button type="button" key={b.id} className="strip" data-tour={!i && r === ws.roles[0] ? "block" : undefined} onClick={() => go("blocks", b.id)}>
                              <span>{blockText(b) || <i>Empty</i>}</span>
                              <small>
                                <span>{b.skills.join(", ")}</span>
                                <span>{usedBy(ws, b.id).length ? `On ${usedBy(ws, b.id).length} resume${usedBy(ws, b.id).length > 1 ? "s" : ""}` : "Not used yet"}</span>
                              </small>
                            </button>
                          ),
                        )}
                        {!filtering && <QuickAdd label="Add an accomplishment" onAdd={(t) => addBlock(r.id, t)} />}
                      </div>
                    </article>
                  );
                }}
              </Sortable>
            </section>
          );
        })}
        {!filtering && (
          <section className="start">
            <h2>{ws.roles.length ? "Add another" : "Start with a job, project or school"}</h2>
            <div className="buttons">
              <button type="button" onClick={() => addRole("work")}>Job</button>
              <button type="button" onClick={() => addRole("project")}>Project</button>
              <button type="button" onClick={() => addRole("education")}>School</button>
              <button type="button" onClick={() => addRole("volunteer")}>Volunteer role</button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function removeRole(role: Role, count: number) {
  update((w) => {
    const gone = new Set(w.blocks.filter((b) => b.roleId === role.id).map((b) => b.id));
    w.roles = w.roles.filter((r) => r.id !== role.id);
    w.blocks = w.blocks.filter((b) => !gone.has(b.id));
    for (const r of w.resumes) for (const s of r.sections) if (s.type === "roles") s.entries = s.entries.filter((e) => e.roleId !== role.id);
  });
  say(count ? `Deleted, with ${count} accomplishment${count > 1 ? "s" : ""}` : "Deleted", true);
}

function RoleForm({ role, close }: { role: Role; close: () => void }) {
  const set = (k: keyof Role) => (v: string) => update((w) => void Object.assign(w.roles.find((r) => r.id === role.id)!, { [k]: v }), `role-${role.id}-${k}`);
  const school = role.kind === "education";
  return (
    <form className="role-form" onSubmit={(e) => (e.preventDefault(), close())}>
      <div className="pair">
        <Field label={school ? "Degree or course" : "Title"} value={role.title} onChange={set("title")} />
        <Field label={school ? "School" : "Organization"} value={role.org} onChange={set("org")} />
      </div>
      <div className="trio">
        <Field label="Location" value={role.place} onChange={set("place")} />
        <Field label="Start" value={role.start} onChange={set("start")} placeholder="Mar 2023" />
        <Field label="End" value={role.end} onChange={set("end")} placeholder="Present" />
      </div>
      <div className="ends"><button type="submit" className="main">Done</button></div>
    </form>
  );
}
