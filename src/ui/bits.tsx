import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { undo } from "../store";

/* ---- fields ---- */

type FieldProps = { label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; hint?: string; quiet?: boolean };

export function Field({ label, value, onChange, placeholder, type = "text", hint, quiet }: FieldProps) {
  const id = useId();
  return (
    <div className={quiet ? "field quiet" : "field"}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value} placeholder={placeholder} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Area({ label, value, onChange, placeholder, hint, rows = 2, quiet, autoFocus }: FieldProps & { rows?: number; autoFocus?: boolean }) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    const seen = { w: el.clientWidth };
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== seen.w) {
        seen.w = el.clientWidth;
        fit();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div className={quiet ? "field quiet" : "field"}>
      <label htmlFor={id}>{label}</label>
      <textarea id={id} ref={ref} rows={rows} value={value} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}

/** A list typed as "a, b, c". Keeps the raw text while typing so commas and spaces survive. */
export function ListField({ label, value, onChange, placeholder, hint }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string; hint?: string }) {
  const [raw, setRaw] = useState(value.join(", "));
  const parse = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
  useEffect(() => {
    if (parse(raw).join() !== value.join()) setRaw(value.join(", "));
  }, [value]);
  return <Field label={label} value={raw} placeholder={placeholder} hint={hint} onChange={(v) => (setRaw(v), onChange(parse(v)))} />;
}

/* ---- icons ---- */

const PATHS = {
  grip: "M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01",
  eye: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 9.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  off: "M2 2l12 12M6.5 3.7A6 6 0 0 1 8 3.5c4 0 6.5 4.5 6.5 4.5a11 11 0 0 1-1.9 2.4M4.2 4.9A10.600 10.600 0 0 0 1.500 8S4 12.500 8 12.500a6 6 0 0 0 3-.8",
  x: "M4 4l8 8M12 4l-8 8",
  up: "M8 13V3M4 7l4-4 4 4",
  down: "M8 3v10M4 9l4 4 4-4",
};
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={name === "grip" ? 2.4 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={PATHS[name]} />
  </svg>
);

export const IconButton = ({ icon, label, onClick, pressed }: { icon: keyof typeof PATHS; label: string; onClick: () => void; pressed?: boolean }) => (
  <button type="button" className="icon" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
    <Icon name={icon} />
  </button>
);

/* ---- drag to reorder ---- */

export function Sortable<T>({ items, idOf, label, onMove, children, className }: {
  items: T[];
  idOf: (t: T) => string;
  label: (t: T) => string;
  onMove: (next: T[]) => void;
  children: (t: T, grip: ReactNode) => ReactNode;
  className?: string;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = items.map(idOf);
  const end = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onMove(arrayMove(items, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={end}>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className={className}>
          {items.map((t) => (
            <Row key={idOf(t)} id={idOf(t)} label={label(t)}>
              {(grip) => children(t, grip)}
            </Row>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function Row({ id, label, children }: { id: string; label: string; children: (grip: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const grip = (
    <button type="button" className="icon grip" ref={setActivatorNodeRef} aria-label={`Move ${label}`} title="Drag to move" {...attributes} {...listeners}>
      <Icon name="grip" />
    </button>
  );
  return (
    <div ref={setNodeRef} className={isDragging ? "lifted" : undefined} style={{ transform: CSS.Translate.toString(transform), transition }}>
      {children(grip)}
    </div>
  );
}

/* ---- messages ---- */

type Note = { text: string; undo?: boolean; id: number };
let show: (n: Note | null) => void = () => {};
let noteId = 0;
/** A short message. `undoable` adds an Undo button for the change just made. */
export const say = (text: string, undoable = false) => show({ text, undo: undoable, id: ++noteId });

export function Notes() {
  const [note, setNote] = useState<Note | null>(null);
  show = setNote;
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.undo ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [note]);
  return (
    <div className="notes" role="status">
      {note && (
        <div className="note">
          <span>{note.text}</span>
          {note.undo && (
            <button type="button" onClick={() => (undo(), setNote(null))}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    say(done);
  } catch {
    say("Copying is blocked here. Select the text and copy it yourself.");
  }
}
