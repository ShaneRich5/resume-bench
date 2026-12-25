import { driver, type Config, type Driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";
import { checkSuggestion } from "./assist";
import { pickedIds } from "./model";
import { go, showSide } from "./route";
import { HOME, freshExample, getState } from "./store";

const SEEN = "resume-bench:toured";
export const seenTour = () => {
  try {
    return !!localStorage.getItem(SEEN);
  } catch {
    return true;
  }
};
const markSeen = () => {
  try {
    localStorage.setItem(SEEN, "1");
  } catch {}
};

type Stop = DriveStep & { enter?: () => void };
let running: Driver | undefined;

/** Walks through the open example, from one accomplishment to a sent resume. */
export async function startTour() {
  running?.destroy();
  const reset = await freshExample();
  const { ws } = getState();
  const first = ws.profile.name.split(" ")[0]!;
  const block = ws.blocks[0]!;
  const job = ws.jobs.find((j) => j.status === "interested")!;
  const resume = ws.resumes.find((r) => r.id === job.resumeId)!;
  const flagged = job.suggestions.flatMap((s) => checkSuggestion(ws, s))[0] ?? "";

  const stops: Stop[] = [
    {
      popover: {
        title: `Follow ${first}'s application`,
        description: `${first} wants to be ${/^[aeiou]/i.test(job.title) ? "an" : "a"} ${job.title} at ${job.company}. See how one list of accomplishments becomes the resume for that job.${reset ? " The example has been put back to the start." : ""} It's all made up, and nothing here touches your own resume.`,
        nextBtnText: "Show me",
        showButtons: ["next", "close"],
      },
    },
    {
      enter: () => go("blocks"),
      element: '[data-tour="block"]',
      popover: { title: "Write it once", description: "Each accomplishment lives here, once. Every resume picks from this list.", side: "bottom", align: "start" },
    },
    {
      enter: () => go("blocks", block.id),
      element: '[data-tour="facts"]',
      popover: { title: "Keep the facts behind it", description: "Numbers, tools and names. They never print, but they're what suggestions get checked against later.", side: "top", align: "start" },
    },
    {
      enter: () => (go("resumes", resume.id), showSide("edit")),
      element: '[data-tour="spare"]',
      popover: { title: "Tick what fits this job", description: `${first} left this one off. Tick it to put it on the page, or carry on.`, side: "bottom", align: "start" },
      data: { waitFor: () => [...pickedIds(getState().ws.resumes.find((r) => r.id === resume.id))].length > pickedIds(resume).size },
    },
    {
      enter: () => (go("resumes", resume.id), showSide("page")),
      element: ".count",
      popover: { title: "The page keeps up", description: "This count comes from the real PDF, not a guess. Click any line on the page to edit it.", side: "bottom", align: "start" },
    },
    {
      enter: () => go("jobs", job.id),
      element: '[data-tour="match"]',
      popover: { title: "Paste a job post", description: "Green is already on the resume. Blue is something you've written but left off. Grey isn't written down anywhere yet.", side: "right", align: "start" },
    },
    {
      enter: () => go("jobs", job.id),
      element: '[data-tour="flag"]',
      popover: { title: "Suggestions get checked", description: `A chatbot wrote this line, but ${first}'s facts never mention ${flagged}. Resume Bench points that out before it reaches the page.`, side: "right", align: "start" },
    },
    {
      enter: () => go("jobs", job.id),
      element: '[data-tour="send"]',
      popover: { title: "Know exactly what you sent", description: "Record an application and that resume is locked, with its PDF. Edit everything else freely afterwards.", side: "top", align: "start" },
    },
    {
      enter: () => showSide("edit"),
      element: '[data-tour="own"]',
      popover: {
        title: "Now make yours",
        description: "Your own page starts empty and stays in your browser, with no account. Or keep looking around here.",
        side: "bottom",
        align: "end",
        doneBtnText: "Start mine",
      },
    },
  ];

  let watch: ReturnType<typeof setInterval> | undefined;
  const d = driver();
  const move = (to: number) => {
    clearInterval(watch);
    const stop = stops[to];
    if (!stop) return;
    stop.enter?.();
    // Let the new screen draw, then point at it.
    setTimeout(() => {
      if (!d.isActive()) return;
      d.moveTo(to);
      const met: (() => boolean) | undefined = stop.data?.waitFor;
      if (met && !met()) watch = setInterval(() => met() && (clearInterval(watch), setTimeout(() => d.isActive() && d.getActiveIndex() === to && move(to + 1), 700)), 150);
    }, 60);
  };
  const config: Config = {
    steps: stops.map(({ enter: _, ...s }) => s),
    popoverClass: "tour",
    showProgress: true,
    progressText: "{{current}} of {{total}}",
    nextBtnText: "Next",
    prevBtnText: "Back",
    closeBtnLabel: "Leave the walkthrough",
    overlayOpacity: 0.45,
    stagePadding: 6,
    stageRadius: 10,
    overlayClickBehavior: "none",
    waitForElement: 4000,
    animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
    onNextClick: (_el, _step, { driver: x }) => move((x.getActiveIndex() ?? 0) + 1),
    onPrevClick: (_el, _step, { driver: x }) => move((x.getActiveIndex() ?? 1) - 1),
    onDoneClick: () => {
      markSeen();
      location.href = `${HOME}#/blocks`;
    },
    onDestroyed: () => {
      clearInterval(watch);
      markSeen();
      showSide("edit");
      running = undefined;
    },
  };
  d.setConfig(config);
  running = d;
  d.drive();
}
