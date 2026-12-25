import { useRef, useState } from "react";
import { EXAMPLES } from "../examples";
import { download, restore, toZip, type Restored } from "../files";
import { emptyWorkspace, isEmpty, today, type Workspace } from "../model";
import { go } from "../route";
import { allPdfs, getState, openSlot, replaceMine, resetSlot, update, useStore } from "../store";
import { say } from "./bits";

export async function saveFolder(ws: Workspace) {
  const zip = toZip({ ...ws, lastBackup: today() }, await allPdfs(ws.sent.map((s) => s.id)));
  download(`resume-bench-${today()}.zip`, new Blob([zip as Uint8Array<ArrayBuffer>], { type: "application/zip" }));
  update((w) => void (w.lastBackup = today()));
  say("Backup downloaded");
}

const tally = (w: Workspace) =>
  [[w.blocks.length, "accomplishment"], [w.resumes.length, "resume"], [w.jobs.length, "job"]]
    .map(([n, s]) => `${n} ${s}${n === 1 ? "" : "s"}`)
    .join(", ");

export function Data() {
  const { ws, slot } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState<Restored | null>(null);
  const [error, setError] = useState("");
  const [clear, setClear] = useState(false);
  const mine = slot === "mine";

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setError("");
    setReady(null);
    try {
      const r = await restore(f);
      if (getState().slot === "mine" && isEmpty(getState().ws)) await use(r);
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
    <div className="board narrow">
      <div className="lead">
        <h1>Your data</h1>
        <p>Everything stays in this browser. Nothing is sent anywhere, and there is no account.</p>
      </div>

      <section className="card">
        <h2>Back it up</h2>
        <p>
          Clearing your browser clears this too, and Safari can clear it after a week without a visit. Download a copy when you've done real work.{" "}
          {mine && !isEmpty(ws) && <b>{ws.lastBackup ? `Last backup: ${new Date(`${ws.lastBackup}T00:00`).toLocaleDateString()}.` : "No backup yet."}</b>}
        </p>
        <div className="buttons">
          <button type="button" className="main" disabled={isEmpty(ws)} onClick={() => void saveFolder(ws)}>Download a backup</button>
          <button type="button" onClick={() => file.current!.click()}>Restore</button>
          <input ref={file} type="file" hidden accept=".zip,.json,application/zip,application/json" onChange={(e) => (void pick(e.target.files?.[0]), (e.target.value = ""))} />
        </div>
        <p className="hint">Restore also reads backups from the first Resume Bench page.</p>
        {error && <p className="error" role="alert">{error}</p>}
        {ready && (
          <div className="confirm" role="alert">
            <p>This replaces your own data with {tally(ready.workspace)}. Download a backup first if you want to keep what's here.</p>
            <div className="ends">
              <button type="button" onClick={() => setReady(null)}>Cancel</button>
              <button type="button" className="main" onClick={() => void use(ready)}>Replace my data</button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Keep it in your own repository</h2>
        <p>The backup is a folder of small, readable files: one per accomplishment, resume and job, and one folder for each application you've sent. Unzip it into a Git repository and every backup becomes a version you can look back on.</p>
        <p><b>Make that repository private.</b> It holds your contact details and job search. A fork of a public repository is always public, so create a new private one instead of forking.</p>
      </section>

      <section className="card">
        <h2>Look at an example</h2>
        <p>Made-up people and companies. Examples open separately from your own data.</p>
        <div className="examples">
          {EXAMPLES.map((e) => (
            <button type="button" key={e.id} aria-pressed={slot === `example:${e.id}`} onClick={() => void openSlot(`example:${e.id}`).then(() => go("resumes"))}>
              <b>{e.label}</b>
              <span>{e.about}</span>
            </button>
          ))}
        </div>
        {!mine && <button type="button" className="plain" onClick={() => void resetSlot(slot).then(() => say("Example reset"))}>Undo my changes to this example</button>}
      </section>

      {mine && !isEmpty(ws) && (
        <section className="card">
          <h2>Start over</h2>
          {clear ? (
            <div className="confirm">
              <p>Delete {tally(ws)} from this browser? This can't be undone.</p>
              <div className="ends">
                <button type="button" onClick={() => setClear(false)}>Cancel</button>
                <button type="button" className="danger solid" onClick={() => void replaceMine(emptyWorkspace()).then(() => (setClear(false), say("Everything deleted from this browser")))}>Delete everything</button>
              </div>
            </div>
          ) : (
            <button type="button" className="plain danger" onClick={() => setClear(true)}>Delete everything in this browser</button>
          )}
        </section>
      )}
    </div>
  );
}
