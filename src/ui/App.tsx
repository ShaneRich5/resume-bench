import { useEffect } from "react";
import { EXAMPLES } from "../examples";
import { download } from "../files";
import { isEmpty, resolve, today } from "../model";
import { go, useRoute, type Tab } from "../route";
import { EXAMPLE, EXAMPLE_PAGE, HOME, openSlot, undo, useStore, type Slot } from "../store";
import { Choice, IconButton, Notes, say } from "./bits";
import { Blocks } from "./Blocks";
import { Data, ExampleCards } from "./Data";
import { Jobs } from "./Jobs";
import { Paper } from "./Paper";
import { Resumes } from "./Resumes";

const NAV: [Tab, string][] = [["blocks", "Accomplishments"], ["resumes", "Resumes"], ["jobs", "Jobs"], ["data", EXAMPLE ? "About" : "Your data"]];
const tour = async () => (await import("../tour")).startTour();

export function App() {
  const { ready, ws, slot, save, undo: steps, broken } = useStore();
  const { tab, id } = useRoute();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.("input:not([type=radio], [type=checkbox]), textarea");
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !typing && steps) {
        e.preventDefault();
        undo();
        say("Undone");
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [steps]);
  useEffect(() => {
    scrollTo(0, 0);
  }, [tab]);
  // The walkthrough starts by itself on a first visit, or from a link that asks for it.
  useEffect(() => {
    if (!ready || !EXAMPLE) return;
    const run = async () => {
      if (location.hash === "#tour" || !(location.hash || (await import("../tour")).seenTour())) void tour();
    };
    void run();
    addEventListener("hashchange", run);
    return () => removeEventListener("hashchange", run);
  }, [ready]);

  if (!ready) return null;
  if (broken) return <Broken data={broken} />;
  const first = !EXAMPLE && isEmpty(ws);
  const weekAgo = today(new Date(Date.now() - 7 * 864e5));
  const remind = !EXAMPLE && !first && ws.blocks.length + ws.jobs.length > 2 && (!ws.lastBackup || ws.lastBackup < weekAgo);
  return (
    <>
      <header className="top">
        <a className="brand" href={EXAMPLE ? HOME : "#/resumes"}>
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden><rect width="20" height="20" rx="4.500" /><path d="M4 5h12M4 9.500h12" /><path d="M6.500 14.500H16" className="off" /></svg>
          <span>Resume Bench</span>
        </a>
        <nav aria-label="Main">
          {NAV.map(([t, label]) => <a key={t} href={`#/${t}`} aria-current={t === tab ? "page" : undefined}>{label}</a>)}
        </nav>
        <div className="state">
          {save === "failed" ? <span className="error" role="alert">Can't save in this browser. Download a backup.</span> : !EXAMPLE && !first && <span>{save === "saving" ? "Saving" : "Saved"}</span>}
          {remind && <a href="#/data">{ws.lastBackup ? "Time for a backup" : "Back up your work"}</a>}
          {steps > 0 && <IconButton icon="undo" label="Undo" onClick={undo} />}
          {EXAMPLE && (
            <>
              <Choice bare className="switch" label="Example" value={slot} options={EXAMPLES.map((e): [Slot, string] => [`example:${e.id}`, e.label])} onChange={(v) => void openSlot(v).then(() => go("resumes"))} />
              <button type="button" onClick={() => void tour()}>Walkthrough</button>
              <a className="button main" data-tour="own" href={HOME}>Make your own</a>
            </>
          )}
        </div>
      </header>
      <main>
        {first && tab === "resumes" ? <Welcome /> : tab === "blocks" ? <Blocks id={id} /> : tab === "jobs" ? <Jobs id={id} /> : tab === "data" ? <Data /> : <Resumes id={id} />}
      </main>
      <Notes />
    </>
  );
}

const SHOWN = EXAMPLES[0]!.make();
const SHOWN_DOC = resolve(SHOWN, SHOWN.resumes.at(-1)!);

function Welcome() {
  return (
    <div className="welcome">
      <div>
        <h1>Write it once.<br />Fit it to every job.</h1>
        <p>Keep your accomplishments in one place, build a resume for each job from them, and always know which version you sent.</p>
        <div className="buttons">
          <button type="button" className="main" onClick={() => go("blocks")}>Start mine</button>
          <a className="button" href={`${EXAMPLE_PAGE}#tour`}>See how it works</a>
          <a className="button ghost" href="#/data">Restore a backup</a>
        </div>
        <h2>Or look around a finished one</h2>
        <ExampleCards />
        <p className="aside">Everything stays in this browser. There is no account, and nothing is sent anywhere.</p>
      </div>
      <div className="mat" aria-hidden>
        <div className="scene">
          <Paper doc={SHOWN_DOC} />
          <p className="cut a">Wrote the onboarding guide now used in all five city stores.</p>
          <p className="cut b">Cleaned 48,000 catalog records with Python.</p>
        </div>
      </div>
    </div>
  );
}

function Broken({ data }: { data: unknown }) {
  return (
    <div className="scroll">
      <div className="column lead">
        <h1>Your saved work can't be opened</h1>
        <p>It's still in this browser and hasn't been changed. Download it as it is, so nothing is lost while this gets fixed.</p>
        <div className="buttons"><button type="button" className="main" onClick={() => download("resume-bench-rescue.json", new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }))}>Download it</button></div>
      </div>
    </div>
  );
}
