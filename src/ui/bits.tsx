import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { undo } from "../store";

/* ---- icons ---- */

const PATHS = {
  grip: "M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01",
  eye: "M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 9.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  off: "M2 2l12 12M6.5 3.7A6 6 0 0 1 8 3.5c4 0 6.5 4.5 6.5 4.5a11 11 0 0 1-1.9 2.4M4.2 4.9A10.6 10.6 0 0 0 1.5 8S4 12.5 8 12.5a6 6 0 0 0 3-.8",
  x: "M4 4l8 8M12 4l-8 8",
  more: "M3.5 8h.01M8 8h.01M12.5 8h.01",
  down: "M4.5 6.5L8 10l3.5-3.5",
  undo: "M5.5 3L2.5 6l3 3M2.5 6h7a4 4 0 0 1 0 8H6",
  plus: "M8 3.5v9M3.5 8h9",
  check: "M3.5 8.5l3 3 6-7",
  lock: "M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v6.5h-9z",
  back: "M9.5 3.5L5 8l4.5 4.5",
  type: "M2 12.5L5.500 3.500 9 12.500M3.200 9.500h4.600M14 12.500V8M14 10.300a2 2.200 0 1 1-4 0 2 2.200 0 0 1 4 0z",
  whole: "M3.500 2h9v12h-9zM6 5h4M6 7.500h4",
  search: "M7 11.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM10.300 10.300L13.500 13.500",
  wide: "M2 3v10M14 3v10M4.500 8h7M6.500 6l-2 2 2 2M9.500 6l2 2-2 2",
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name }: { name: IconName }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={name === "grip" || name === "more" ? 2.2 : 1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={PATHS[name]} />
  </svg>
);

export const IconButton = ({ icon, label, onClick, pressed, disabled }: { icon: IconName; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean }) => (
  <button type="button" className="icon" aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    <Icon name={icon} />
  </button>
);

/* ---- fields ---- */

type FieldProps = { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: ReactNode; bare?: boolean; className?: string };

const box = (bare?: boolean, extra = "") => `field${bare ? " bare" : ""} ${extra}`.trim();

export function Field({ label, value, onChange, placeholder, type = "text", hint, bare, className }: FieldProps & { type?: string }) {
  const id = useId();
  return (
    <div className={box(bare, className)}>
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value} placeholder={placeholder} autoComplete="off" onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Area({ label, value, onChange, placeholder, hint, rows = 1, bare, className, autoFocus, onKeyDown }: FieldProps & { rows?: number; autoFocus?: boolean; onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void }) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + (bare ? 0 : 2)}px`;
    };
    fit();
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === w) return;
      w = el.clientWidth;
      fit();
    });
    ro.observe(el);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [value, bare]);
  useEffect(() => {
    if (autoFocus) ref.current!.setSelectionRange(value.length, value.length);
  }, []);
  return (
    <div className={box(bare, className)}>
      <label htmlFor={id}>{label}</label>
      <textarea id={id} ref={ref} rows={rows} value={value} placeholder={placeholder} autoFocus={autoFocus} onKeyDown={onKeyDown} onChange={(e) => onChange(e.target.value)} />
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function Choice<T extends string>({ label, value, options, onChange, bare, className }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void; bare?: boolean; className?: string }) {
  const id = useId();
  return (
    <div className={box(bare, `choice ${className ?? ""}`)}>
      <label htmlFor={id}>{label}</label>
      <span>
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <Icon name="down" />
      </span>
    </div>
  );
}

/** A list typed as "a, b, c". Keeps the raw text while typing so commas and spaces survive. */
export function ListField({ value, onChange, ...rest }: Omit<FieldProps, "value" | "onChange"> & { value: string[]; onChange: (v: string[]) => void }) {
  const [raw, setRaw] = useState(value.join(", "));
  const parse = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
  useEffect(() => {
    if (parse(raw).join() !== value.join()) setRaw(value.join(", "));
  }, [value]);
  return <Field {...rest} value={raw} onChange={(v) => (setRaw(v), onChange(parse(v)))} />;
}

/** One line that adds something on Enter and stays ready for the next. */
export function QuickAdd({ label, onAdd }: { label: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  const add = () => {
    if (!text.trim()) return;
    onAdd(text.trim());
    setText("");
  };
  return (
    <form className="quick" onSubmit={(e) => (e.preventDefault(), add())}>
      <Icon name="plus" />
      <input aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} />
      {text.trim() && <button type="submit">Add</button>}
    </form>
  );
}

/* ---- a small menu ---- */

export type MenuItem = { label: string; onClick: () => void; danger?: boolean; detail?: string; current?: boolean; icon?: IconName } | false | null | undefined;

export function Menu({ label, items, children, icon, className }: { label: string; items?: MenuItem[]; children?: ReactNode; icon?: IconName; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !ref.current!.contains(e.target as Node) && setOpen(false);
    const key = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      ref.current!.querySelector("button")!.focus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => (document.removeEventListener("pointerdown", away), document.removeEventListener("keydown", key));
  }, [open]);
  return (
    <div className={`menu ${className ?? ""}`.trim()} ref={ref}>
      <button type="button" className="icon" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name={icon ?? (children ? "type" : "more")} />
      </button>
      {open && (
        <div className="menu-list">
          {children}
          {items?.map((i, n) => i && (
            <button type="button" key={n} className={i.danger ? "danger" : undefined} aria-current={i.current || undefined} onClick={() => (setOpen(false), i.onClick())}>
              {i.icon && <Icon name={i.icon} />}
              <span>
                {i.label}
                {i.detail && <small>{i.detail}</small>}
              </span>
              {i.current && <Icon name="check" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---- motion ---- */

/** Slides rows marked `data-glide` to their new place. Call the returned function just before the change. */
export function useGlide(ref: RefObject<HTMLElement | null>) {
  const before = useRef<Map<string, number> | null>(null);
  const rows = () => [...(ref.current?.querySelectorAll<HTMLElement>("[data-glide]") ?? [])];
  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (!was || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const el of rows()) {
      const from = was.get(el.dataset.glide!);
      const by = from === undefined ? 0 : from - el.getBoundingClientRect().top;
      if (from === undefined) el.animate([{ opacity: 0 }, { opacity: 1 }], 220);
      else if (by) el.animate([{ translate: `0 ${by}px` }, { translate: "0 0" }], { duration: 280, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
    }
  });
  return () => void (before.current = new Map(rows().map((el) => [el.dataset.glide!, el.getBoundingClientRect().top])));
}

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
            <Row key={idOf(t)} id={idOf(t)} label={label(t)} alone={items.length < 2}>
              {(grip) => children(t, grip)}
            </Row>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function Row({ id, label, alone, children }: { id: string; label: string; alone: boolean; children: (grip: ReactNode) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const grip = (
    <button type="button" className="icon grip" ref={setActivatorNodeRef} aria-label={`Move ${label}`} title="Drag to move" hidden={alone} {...attributes} {...listeners}>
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
        <div className="note" key={note.id}>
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
