import { useSyncExternalStore } from "react";

export type Tab = "blocks" | "resumes" | "jobs" | "data";
const TABS: Tab[] = ["blocks", "resumes", "jobs", "data"];

/** GitHub Pages can't send unknown paths to the app, so places live after the #. */
export const go = (tab: Tab, id?: string) => void (location.hash = `#/${tab}${id ? `/${id}` : ""}`);

export function useRoute(): { tab: Tab; id?: string } {
  const hash = useSyncExternalStore(
    (l) => (addEventListener("hashchange", l), () => removeEventListener("hashchange", l)),
    () => location.hash,
  );
  const [, tab, id] = hash.split("/");
  return { tab: TABS.includes(tab as Tab) ? (tab as Tab) : "resumes", id };
}
