import { useEffect } from "react";
import { EXAMPLES } from "../examples";
import { isEmpty, today } from "../model";
import { go, useRoute, type Tab } from "../route";
import { openSlot, undo, useStore } from "../store";
import { Notes, say } from "./bits";
import { Blocks } from "./Blocks";
import { Data } from "./Data";
import { Jobs } from "./Jobs";
import { Resumes } from "./Resumes";

const NAV: [Tab, string][] = [["blocks", "Accomplishments"], ["resumes", "Resumes"], ["jobs", "Jobs"], ["data", "Your data"]];

export function App() {
  const { ready, ws, slot, save, undo: steps } = useStore();
  const { tab, id } = useRoute();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.("input:not([type=radio]), textarea");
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

  if (!ready) return null;
  const example = EXAMPLES.find((e) => slot === `example:${e.id}`);
  const first = slot === "mine" && isEmpty(ws);
  const weekAgo = today(new Date(Date.now() - 7 * 864e5));
  const remind = slot === "mine" && !first && ws.blocks.length + ws.jobs.length > 2 && (!ws.lastBackup || ws.lastBackup < weekAgo);
  return (
    <>
      <header className="top">
        <a className="brand" href="#/resumes">Resume Bench</a>
        <nav aria-label="Main">
          {NAV.map(([t, label]) => (
            <a key={t} href={`#/${t}`} aria-current={t === tab ? "page" : undefined}>{label}</a>
          ))}
        </nav>
        <div className="state">
          <button type="button" className="plain" disabled={!steps} onClick={undo}>Undo</button>
          {remind && <a href="#/data">{ws.lastBackup ? "Time for a backup" : "Back up your work"}</a>}
          <span className={save === "failed" ? "error" : "dim"} role={save === "failed" ? "alert" : undefined}>
            {save === "failed" ? "Can't save in this browser. Download a backup." : save === "saving" ? "Saving" : "Saved in this browser"}
          </span>
        </div>
      </header>
      {example && (
        <div className="example">
          <span>You're looking at a made-up example: {example.label.toLowerCase()}.</span>
          <button type="button" onClick={() => void openSlot("mine").then(() => go("resumes"))}>Go to my own</button>
        </div>
      )}
      <main>
        {first && tab !== "data" && tab !== "blocks" ? <Welcome /> : tab === "blocks" ? <Blocks /> : tab === "jobs" ? <Jobs id={id} /> : tab === "data" ? <Data /> : <Resumes id={id} />}
      </main>
      <Notes />
    </>
  );
}

function Welcome() {
  return (
    <div className="welcome">
      <div>
        <h1>Write it once.<br />Fit it to every job.</h1>
        <p>Keep your accomplishments in one place, build a resume for each job from them, and always know which version you sent.</p>
        <div className="buttons">
          <button type="button" className="main" onClick={() => go("blocks")}>Start mine</button>
          <button type="button" onClick={() => go("data")}>Restore a backup</button>
        </div>
        <h2>Or look around an example first</h2>
        <div className="examples">
          {EXAMPLES.map((e) => (
            <button type="button" key={e.id} onClick={() => void openSlot(`example:${e.id}`).then(() => go("resumes"))}>
              <b>{e.label}</b>
              <span>{e.about}</span>
            </button>
          ))}
        </div>
        <p className="hint">Everything stays in this browser. There is no account, and nothing is sent anywhere.</p>
      </div>
      <div className="mat" aria-hidden>
        <div className="collage">
          <p className="cut a">Built weekly schedules for 14 staff and covered call-outs without overtime.</p>
          <p className="cut b">Moved invoice generation to background queues, from 3 hours to 12 minutes.</p>
          <p className="cut c off">Not on this resume</p>
          <p className="cut d">Wrote the onboarding guide now used in all five city stores.</p>
        </div>
      </div>
    </div>
  );
}
