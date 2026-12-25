import type { ReactNode } from "react";
import { blockText, uid, usedBy, type Block, type Resume, type RoleKind, type Workspace } from "../model";
import { update } from "../store";
import { Area, IconButton, ListField, say } from "./bits";

const find = (w: Workspace, id: string) => w.blocks.find((b) => b.id === id)!;

export const addBlock = (roleId: string, text: string, then?: (w: Workspace, id: string) => void) =>
  update((w) => {
    const id = uid("b");
    w.blocks.push({ id, roleId, facts: "", skills: [], wordings: [{ id: uid("w"), text }] });
    then?.(w, id);
  });

export function deleteBlock(id: string) {
  update((w) => {
    w.blocks = w.blocks.filter((b) => b.id !== id);
    for (const r of w.resumes) for (const s of r.sections) if (s.type === "roles") for (const e of s.entries) e.picks = e.picks.filter((p) => p.blockId !== id);
  });
  say("Accomplishment deleted", true);
}

export const addLabel = (kind: RoleKind) => (kind === "education" ? "Add honors, coursework or activities" : "Add an accomplishment");

/** Edits an accomplishment where it stands. On a resume, `use` also chooses which wording prints there. */
export function BlockEditor({ block, ws, close, use, foot }: {
  block: Block;
  ws: Workspace;
  close: () => void;
  use?: { resume: Resume; wordingId: string; choose: (wordingId: string) => void };
  foot?: ReactNode;
}) {
  const edit = (key: string, fn: (b: Block) => void) => update((w) => fn(find(w, block.id)), `${key}-${block.id}`);
  const all = block.wordings.map((w) => w.text).join(" ");
  const shownId = use?.wordingId ?? block.wordings[0]!.id;
  const wordings = use ? block.wordings.filter((w) => w.id === shownId) : block.wordings;
  const elsewhere = use ? usedBy(ws, block.id, shownId).filter((r) => r.id !== use.resume.id) : [];

  const addWording = () => {
    const id = uid("w");
    update((w) => void find(w, block.id).wordings.push({ id, text: use ? blockText(block, shownId) : "" }));
    use?.choose(id);
  };
  const removeWording = (id: string) => {
    update((w) => {
      const b = find(w, block.id);
      b.wordings = b.wordings.filter((x) => x.id !== id);
      for (const r of w.resumes) for (const s of r.sections) if (s.type === "roles") for (const e of s.entries) for (const p of e.picks) if (p.wordingId === id) p.wordingId = b.wordings[0]!.id;
    });
    say("Wording removed", true);
  };

  return (
    <div className="editor" onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), close())}>
      {use && block.wordings.length > 1 && (
        <div className="tabs" role="radiogroup" aria-label="Wording on this resume">
          {block.wordings.map((w, i) => (
            <button type="button" role="radio" key={w.id} aria-checked={w.id === shownId} title={w.text} onClick={() => use.choose(w.id)}>
              Wording {i + 1}
            </button>
          ))}
        </div>
      )}
      {wordings.map((w, i) => (
        <div className="wording" key={w.id}>
          <Area
            className="print"
            label={use || !i ? "On the page" : `Wording ${i + 1}`}
            value={w.text}
            autoFocus={!i}
            placeholder="What you did, and what changed because of it"
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), close())}
            onChange={(v) => edit(`w${w.id}`, (b) => void (b.wordings.find((x) => x.id === w.id)!.text = v))}
          />
          {block.wordings.length > 1 && <IconButton icon="x" label="Remove this wording" onClick={() => removeWording(w.id)} />}
        </div>
      ))}
      {elsewhere.length > 0 && (
        <p className="aside">
          Also on {elsewhere.length === 1 ? elsewhere[0]!.name || "another resume" : `${elsewhere.length} other resumes`}, so edits show there too.{" "}
          <button type="button" className="link" onClick={addWording}>Write one just for this resume</button>
        </p>
      )}
      <div className="pencil" data-tour="facts">
        <Area
          label="The facts behind it"
          value={block.facts}
          placeholder="Numbers, tools, names, dates, who helped"
          hint={all && !/\d/.test(all + block.facts) ? "Is there a number that shows it mattered? Rough is fine if you say so." : "Never printed. Suggestions are checked against this."}
          onChange={(v) => edit("facts", (b) => void (b.facts = v))}
        />
        <ListField label="Skills it shows" value={block.skills} placeholder="Excel, scheduling, customer service" onChange={(v) => edit("skills", (b) => void (b.skills = v))} />
      </div>
      <div className="ends">
        {foot}
        {!elsewhere.length && <button type="button" className="ghost" onClick={addWording}>Add a wording</button>}
        <button type="button" className="main" onClick={close}>Done</button>
      </div>
    </div>
  );
}
