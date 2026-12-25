import { useRef, useState } from "react";
import { EXAMPLES } from "../examples";
import { download, restore, toZip, type Restored } from "../files";
import { emptyWorkspace, isEmpty, today, type Workspace } from "../model";
import { go } from "../route";
import { EXAMPLE, EXAMPLE_PAGE, HOME, allPdfs, getState, replaceMine, resetSlot, update, useStore } from "../store";
import { say } from "./bits";

export async function saveFolder(ws: Workspace) {
  const zip = toZip({ ...ws, lastBackup: today() }, await allPdfs(ws.sent.map((s) => s.id)));
  download(`resume-bench-${EXAMPLE ? "example" : today()}.zip`, new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }));
  if (!EXAMPLE) update((w) => void (w.lastBackup = today()));
  say(EXAMPLE ? "Example downloaded" : "Backup downloaded");
}

const tally = (w: Workspace) => [[w.blocks.length, "accomplishment"], [w.resumes.length, "resume"], [w.jobs.length, "job"]].map(([n, s]) => `${n} ${s}${n === 1 ? "" : "s"}`).join(", ");

export const ExampleCards = () => (
  <div className="cards">
    {EXAMPLES.map((e) => (
      <a key={e.id} href={`${EXAMPLE_PAGE}?who=${e.id}#/resumes`}>
        <b>{e.label}</b>
        <span>{e.about}</span>
      </a>
    ))}
  </div>
);

export function Data() {
  return (
    <div className="scroll">
      <div className="column">{EXAMPLE ? <AboutExample /> : <Mine />}</div>
    </div>
  );
}

function AboutExample() {
  const { ws, slot } = useStore();
  return (
    <>
      <div className="lead">
        <h1>About this example</h1>
        <p>{ws.profile.name} and every company here are made up. Change anything you like: it stays in this browser and never touches your own resume.</p>
      </div>
      <section className="setting">
        <h2>Make your own</h2>
        <p>Your own page starts empty and is saved separately.</p>
        <div className="buttons"><a className="button main" href={HOME}>Start mine</a></div>
      </section>
      <section className="setting">
        <h2>See the files</h2>
        <p>Resume Bench keeps everything as small, readable files that fit in a Git repository. Download this example to see how they look.</p>
        <div className="buttons">
          <button type="button" onClick={() => void saveFolder(ws)}>Download the files</button>
          <button type="button" className="ghost" onClick={() => void resetSlot(slot).then(() => say("Example put back to the start"))}>Put this example back to the start</button>
        </div>
      </section>
      <section className="setting">
        <h2>Other examples</h2>
        <ExampleCards />
      </section>
    </>
  );
}

function Mine() {
  const { ws } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState<Restored | null>(null);
  const [error, setError] = useState("");
  const [clear, setClear] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setError("");
    setReady(null);
    try {
      const r = await restore(f);
      if (isEmpty(getState().ws)) await use(r);
      else setReady(r);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const use = async (r: Restored) => {
    await replaceMine(r.workspace, r.pdfs);
    setReady(null);
    say(`Restored ${tally(r.workspace)}`);
    go(r.workspace.resumes.length ? "resumes" : "blocks");
  };
  return (
    <>
      <div className="lead">
        <h1>Your data</h1>
        <p>Everything stays in this browser. Nothing is sent anywhere, and there is no account.</p>
      </div>
      <section className="setting">
        <h2>Back it up</h2>
        <p>
          Clearing your browser clears this too, and Safari can clear it after a week without a visit.{" "}
          {!isEmpty(ws) && <b>{ws.lastBackup ? `Last backup: ${new Date(`${ws.lastBackup}T00:00`).toLocaleDateString()}.` : "No backup yet."}</b>}
        </p>
        <div className="buttons">
          <button type="button" className="main" disabled={isEmpty(ws)} onClick={() => void saveFolder(ws)}>Download a backup</button>
          <button type="button" onClick={() => file.current!.click()}>Restore</button>
          <input ref={file} type="file" hidden accept=".zip,.json,application/zip,application/json" onChange={(e) => (void pick(e.target.files?.[0]), (e.target.value = ""))} />
        </div>
        <p className="aside">Restore also reads backups from the first Resume Bench page.</p>
        {error && <p className="error" role="alert">{error}</p>}
        {ready && (
          <div className="confirm" role="alert">
            <p>This replaces your own data with {tally(ready.workspace)}. Download a backup first if you want to keep what's here.</p>
            <div className="buttons">
              <button type="button" className="main" onClick={() => void use(ready)}>Replace my data</button>
              <button type="button" className="ghost" onClick={() => setReady(null)}>Cancel</button>
            </div>
          </div>
        )}
      </section>
      <section className="setting">
        <h2>Keep it in your own repository</h2>
        <p>The backup is a folder of small, readable files: one per accomplishment and resume, and a folder for each job and each application you've sent. Unzip it into a Git repository and every backup becomes a version you can look back on.</p>
        <p><b>Make that repository private.</b> It holds your contact details and job search. A fork of a public repository is always public, so create a new private one instead of forking.</p>
      </section>
      <section className="setting">
        <h2>Look at an example</h2>
        <p>Made-up people and companies, kept apart from your own data.</p>
        <ExampleCards />
      </section>
      {!isEmpty(ws) && (
        <section className="setting">
          <h2>Start over</h2>
          {clear ? (
            <div className="confirm">
              <p>Delete {tally(ws)} from this browser? This can't be undone.</p>
              <div className="buttons">
                <button type="button" className="danger" onClick={() => void replaceMine(emptyWorkspace()).then(() => (setClear(false), say("Everything deleted from this browser")))}>Delete everything</button>
                <button type="button" className="ghost" onClick={() => setClear(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="buttons"><button type="button" className="ghost danger" onClick={() => setClear(true)}>Delete everything in this browser</button></div>
          )}
        </section>
      )}
    </>
  );
}
