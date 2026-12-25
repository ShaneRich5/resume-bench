import { useMemo, useState } from "react";
import { KIND_LABEL, ROLE_KINDS, blockText, dates, pickedIds, uid, type Block, type Role, type RoleKind } from "../model";
import { update, useStore } from "../store";
import { Area, Choice, Field, IconButton, ListField, Sortable, say } from "./bits";

export function Blocks() {
  const { ws } = useStore();
  const [find, setFind] = useState("");
  const [skill, setSkill] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);

  const skills = useMemo(() => {
    const n = new Map<string, number>();
    for (const b of ws.blocks) for (const s of b.skills) n.set(s, (n.get(s) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s);
  }, [ws.blocks]);
  const usedIn = (id: string) => ws.resumes.filter((r) => pickedIds(r).has(id)).length;
  const q = find.trim().toLowerCase();
  const shown = (b: Block) =>
    (!skill || b.skills.includes(skill)) && (!q || [b.facts, ...b.skills, ...b.wordings.map((w) => w.text)].join(" ").toLowerCase().includes(q));

  const addRole = (kind: RoleKind) => {
    const id = uid("p");
    update((w) => void w.roles.push({ id, kind, title: "", org: "", place: "", start: "", end: "" }));
    setRole(id);
  };
  const addBlock = (roleId: string) => {
    const id = uid("b");
    update((w) => void w.blocks.push({ id, roleId, facts: "", skills: [], wordings: [{ id: uid("w"), text: "" }] }));
    setOpen(id);
  };

  return (
    <div className="board">
      <div className="lead">
        <h1>Your accomplishments</h1>
        <p>Write each one once. Every resume you make picks from here.</p>
      </div>
      {ws.blocks.length > 4 && (
        <div className="filter">
          <Field quiet label="Search" value={find} onChange={setFind} placeholder="Search accomplishments" />
          <Choice label="Skill" value={skill} onChange={setSkill} options={[["", "Any skill"], ...skills.map((s): [string, string] => [s, s])]} />
        </div>
      )}
      {ROLE_KINDS.map((kind) => {
        const roles = ws.roles.filter((r) => r.kind === kind);
        if (!roles.length) return null;
        return (
          <section key={kind} className="kind">
            <h2>{KIND_LABEL[kind]}</h2>
            <Sortable
              items={roles}
              idOf={(r) => r.id}
              label={(r) => r.title || "entry"}
              onMove={(next) => update((w) => void (w.roles = [...w.roles.filter((r) => r.kind !== kind), ...next]))}
            >
              {(r, grip) => {
                const blocks = ws.blocks.filter((b) => b.roleId === r.id);
                const list = blocks.filter(shown);
                if (!list.length && (q || skill)) return null;
                return (
                  <article className="role">
                    <header>
                      {grip}
                      <div className="grow">
                        <h3>{[r.title, r.org].filter(Boolean).join(", ") || "Untitled"}</h3>
                        <span className="dim">{[r.place, dates(r)].filter(Boolean).join(", ")}</span>
                      </div>
                      <button type="button" className="plain" aria-expanded={role === r.id} onClick={() => setRole(role === r.id ? null : r.id)}>
                        {role === r.id ? "Done" : "Edit"}
                      </button>
                    </header>
                    {role === r.id && <RoleForm role={r} count={blocks.length} close={() => setRole(null)} />}
                    <div className="strips">
                      {list.map((b) =>
                        open === b.id ? (
                          <BlockForm key={b.id} block={b} close={() => setOpen(null)} />
                        ) : (
                          <button type="button" key={b.id} className="strip" onClick={() => setOpen(b.id)}>
                            <span>{blockText(b) || <i>Empty accomplishment</i>}</span>
                            <small>
                              {[
                                b.skills.join(", "),
                                b.wordings.length > 1 && `${b.wordings.length} wordings`,
                                usedIn(b.id) ? `On ${usedIn(b.id)} resume${usedIn(b.id) > 1 ? "s" : ""}` : "Not used yet",
                              ]
                                .filter(Boolean)
                                .map((t, i) => (
                                  <span key={i}>{t}</span>
                                ))}
                            </small>
                          </button>
                        ),
                      )}
                    </div>
                    <button type="button" className="add" onClick={() => addBlock(r.id)}>
                      Add an accomplishment
                    </button>
                  </article>
                );
              }}
            </Sortable>
          </section>
        );
      })}
      <section className="kind">
        <h2>{ws.roles.length ? "Add another" : "Start with a job, project or school"}</h2>
        <div className="buttons">
          <button type="button" onClick={() => addRole("work")}>Job</button>
          <button type="button" onClick={() => addRole("project")}>Project</button>
          <button type="button" onClick={() => addRole("education")}>School</button>
          <button type="button" onClick={() => addRole("volunteer")}>Volunteer role</button>
        </div>
      </section>
    </div>
  );
}

function RoleForm({ role, count, close }: { role: Role; count: number; close: () => void }) {
  const set = (k: keyof Role) => (v: string) =>
    update((w) => void Object.assign(w.roles.find((r) => r.id === role.id)!, { [k]: v }), `role-${role.id}-${k}`);
  const school = role.kind === "education";
  return (
    <div className="form">
      <Field label={school ? "Degree or course" : "Title"} value={role.title} onChange={set("title")} />
      <Field label={school ? "School" : "Organization"} value={role.org} onChange={set("org")} />
      <Field label="Location" value={role.place} onChange={set("place")} />
      <div className="pair">
        <Field label="Start" value={role.start} onChange={set("start")} placeholder="Mar 2023" />
        <Field label="End" value={role.end} onChange={set("end")} placeholder="Present" />
      </div>
      <button
        type="button"
        className="plain danger"
        onClick={() => {
          update((w) => {
            const gone = new Set(w.blocks.filter((b) => b.roleId === role.id).map((b) => b.id));
            w.roles = w.roles.filter((r) => r.id !== role.id);
            w.blocks = w.blocks.filter((b) => !gone.has(b.id));
            for (const r of w.resumes) for (const s of r.sections) if (s.type === "roles") s.entries = s.entries.filter((e) => e.roleId !== role.id);
          });
          close();
          say(count ? `Deleted, with ${count} accomplishment${count > 1 ? "s" : ""}` : "Deleted", true);
        }}
      >
        Delete {count ? "with its accomplishments" : ""}
      </button>
    </div>
  );
}

export function BlockForm({ block, close }: { block: Block; close: () => void }) {
  const edit = (key: string, fn: (b: Block) => void) => update((w) => fn(w.blocks.find((b) => b.id === block.id)!), `${key}-${block.id}`);
  const noNumber = !!block.wordings[0]!.text && !/\d/.test(block.wordings[0]!.text + block.facts);
  return (
    <div className="strip editing">
      {block.wordings.map((w, i) => (
        <div className="wording" key={w.id}>
          <Area
            label={i ? `Another wording` : "On the resume"}
            value={w.text}
            autoFocus={!i && !w.text}
            placeholder="What you did, and what changed because of it"
            onChange={(v) => edit(`w${w.id}`, (b) => void (b.wordings.find((x) => x.id === w.id)!.text = v))}
          />
          {block.wordings.length > 1 && (
            <IconButton
              icon="x"
              label="Remove this wording"
              onClick={() => {
                update((ws) => {
                  const b = ws.blocks.find((x) => x.id === block.id)!;
                  b.wordings = b.wordings.filter((x) => x.id !== w.id);
                  for (const r of ws.resumes)
                    for (const s of r.sections)
                      if (s.type === "roles") for (const e of s.entries) for (const p of e.picks) if (p.wordingId === w.id) p.wordingId = b.wordings[0]!.id;
                });
                say("Wording removed", true);
              }}
            />
          )}
        </div>
      ))}
      <button type="button" className="plain" onClick={() => edit("nw", (b) => void b.wordings.push({ id: uid("w"), text: "" }))}>
        Add another wording
      </button>
      <Area
        label="The facts behind it"
        value={block.facts}
        rows={2}
        placeholder="Numbers, tools, names, dates, who helped"
        hint={noNumber ? "Is there a number that shows it mattered? Rough is fine if you say so." : "Not printed. Suggested wordings are checked against this."}
        onChange={(v) => edit("facts", (b) => void (b.facts = v))}
      />
      <ListField label="Skills it shows" value={block.skills} placeholder="Excel, scheduling, customer service" onChange={(v) => edit("skills", (b) => void (b.skills = v))} />
      <div className="ends">
        <button
          type="button"
          className="plain danger"
          onClick={() => {
            update((w) => {
              w.blocks = w.blocks.filter((b) => b.id !== block.id);
              for (const r of w.resumes) for (const s of r.sections) if (s.type === "roles") for (const e of s.entries) e.picks = e.picks.filter((p) => p.blockId !== block.id);
            });
            close();
            say("Accomplishment deleted", true);
          }}
        >
          Delete
        </button>
        <button type="button" className="main" onClick={close}>
          Done
        </button>
      </div>
    </div>
  );
}
