import { useSyncExternalStore } from "react";

export type Tab = "blocks" | "resumes" | "jobs" | "data";
const TABS: Tab[] = ["blocks", "resumes", "jobs", "data"];

/** GitHub Pages can't send unknown paths to the app, so places live after the #. */
export const go = (tab: Tab, id?: string) => void (location.hash = `#/${tab}${id ? `/${id}` : ""}`);

const listen = (l: () => void) => (addEventListener("hashchange", l), () => removeEventListener("hashchange", l));

export function useRoute(): { tab: Tab; id?: string } {
  const [, tab, id] = useSyncExternalStore(listen, () => location.hash).split("/");
  return { tab: TABS.includes(tab as Tab) ? (tab as Tab) : "resumes", id };
}

/* On a phone the editor and the page take turns. */
export type Side = "edit" | "page";
let side: Side = "edit";
const sides = new Set<() => void>();
export const showSide = (s: Side) => {
  side = s;
  sides.forEach((l) => l());
};
export const useSide = () => useSyncExternalStore((l) => (sides.add(l), () => sides.delete(l)), () => side);
