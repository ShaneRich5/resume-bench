import { openDB, type IDBPDatabase } from "idb";
import { useSyncExternalStore } from "react";
import { Workspace, emptyWorkspace } from "./model";
import { EXAMPLES } from "./examples";

/* Everything lives in this browser's IndexedDB. The main page only ever opens "mine"; the example page
   only ever opens an example, so looking around never touches real data. */

export const EXAMPLE = document.documentElement.dataset.page === "example";
export const HOME = EXAMPLE ? "../" : "./";
export const EXAMPLE_PAGE = EXAMPLE ? "./" : "./example/";

export type Slot = "mine" | `example:${string}`;
type State = {
  ready: boolean;
  slot: Slot;
  ws: Workspace;
  save: "saved" | "saving" | "failed";
  undo: number;
  /** Saved data this version can't read. Shown for rescue, and never written over. */
  broken?: unknown;
};

const slotOf = (id: string | null): Slot | undefined => (EXAMPLES.some((e) => e.id === id) ? `example:${id}` : undefined);
let state: State = { ready: false, slot: EXAMPLE ? `example:${EXAMPLES[0]!.id}` : "mine", ws: emptyWorkspace(), save: "saved", undo: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
export const getState = () => state;
export const useStore = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), getState);

let db: IDBPDatabase | undefined;
const channel = typeof BroadcastChannel === "undefined" ? undefined : new BroadcastChannel("resume-bench");
const LAST = "resume-bench:example";

async function load(slot: Slot): Promise<Workspace> {
  const saved = await db?.get("workspaces", slot);
  if (saved) {
    const read = Workspace.safeParse(saved);
    if (read.success) return read.data;
    if (slot === "mine") throw saved;
  }
  return slot === "mine" ? emptyWorkspace() : EXAMPLES.find((e) => `example:${e.id}` === slot)?.make() ?? emptyWorkspace();
}

export async function start() {
  try {
    db = await openDB("resume-bench", 1, {
      upgrade(d) {
        d.createObjectStore("workspaces");
        d.createObjectStore("pdfs");
      },
    });
  } catch {
    set({ save: "failed" });
  }
  let slot = state.slot;
  if (EXAMPLE) {
    let last: string | null = null;
    try {
      last = localStorage.getItem(LAST);
    } catch {}
    slot = slotOf(new URLSearchParams(location.search).get("who")) ?? slotOf(last) ?? slot;
  }
  try {
    set({ slot, ws: await load(slot), ready: true });
  } catch (broken) {
    set({ ready: true, broken });
    return;
  }
  if (channel)
    channel.onmessage = async (e) => {
      // Another tab saved. Follow it, unless this tab has something unsaved of its own.
      if (e.data === state.slot && !timer) set({ ws: await load(state.slot) });
    };
  addEventListener("pagehide", () => void flush());
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && void flush());
}

export async function openSlot(slot: Slot) {
  await flush();
  history.length = 0;
  set({ slot, ws: await load(slot), undo: 0 });
  try {
    if (slot !== "mine") localStorage.setItem(LAST, slot.slice("example:".length));
  } catch {}
}

export async function resetSlot(slot: Slot) {
  await flush();
  await db?.delete("workspaces", slot);
  await openSlot(slot);
}

/** Puts the open example back to how it started. True if anything had changed. */
export async function freshExample(): Promise<boolean> {
  await flush();
  const seed = EXAMPLES.find((e) => `example:${e.id}` === state.slot);
  if (!seed || JSON.stringify(state.ws) === JSON.stringify(seed.make())) return false;
  await resetSlot(state.slot);
  return true;
}

/* ---- saving ---- */

let timer: ReturnType<typeof setTimeout> | undefined;
let asked = false;

export async function flush() {
  if (!timer) return;
  clearTimeout(timer);
  timer = undefined;
  const { slot, ws } = state;
  try {
    if (!db) throw new Error("no storage");
    await db.put("workspaces", ws, slot);
    if (!timer) set({ save: "saved" });
    channel?.postMessage(slot);
    // Ask the browser not to clear this site's data. It may say no, which is why backups exist.
    if (!asked && slot === "mine") {
      asked = true;
      void navigator.storage?.persist?.();
    }
  } catch {
    set({ save: "failed" });
  }
}

/* ---- changing ---- */

const history: { ws: Workspace; key?: string; at: number }[] = [];

/** Edits a copy, keeps the old one for undo. Edits with the same `key` in a row undo as one. */
export function update(recipe: (w: Workspace) => void, key?: string) {
  const last = history.at(-1);
  const now = Date.now();
  if (key && last?.key === key && now - last.at < 1500) last.at = now;
  else {
    history.push({ ws: state.ws, key, at: now });
    if (history.length > 60) history.shift();
  }
  const ws = structuredClone(state.ws);
  recipe(ws);
  commit(ws);
}

function commit(ws: Workspace) {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), 400);
  set({ ws, save: "saving", undo: history.length });
}

export function undo() {
  const last = history.pop();
  if (last) commit(last.ws);
}

export async function replaceMine(ws: Workspace, pdfs = new Map<string, Uint8Array>()) {
  await flush();
  for (const [id, bytes] of pdfs) await db?.put("pdfs", bytes, id);
  await db?.put("workspaces", ws, "mine");
  await openSlot("mine");
}

/* ---- the exact PDFs that were sent ---- */

export const savePdf = async (id: string, blob: Blob) => void (await db?.put("pdfs", new Uint8Array(await blob.arrayBuffer()), id));
export const loadPdf = async (id: string): Promise<Uint8Array | undefined> => db?.get("pdfs", id);
export async function allPdfs(ids: string[]) {
  const out = new Map<string, Uint8Array>();
  for (const id of ids) {
    const b = await loadPdf(id);
    if (b) out.set(id, b);
  }
  return out;
}
