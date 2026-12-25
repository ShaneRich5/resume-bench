import { useState } from "react";
import { download, fileName } from "../files";
import { placeholders, plainText, resolveWithRefs, today, type Resume, type Workspace } from "../model";
import { update } from "../store";
import { Choice, IconButton, Menu, copy, say } from "./bits";
import { Paper, usePdf } from "./Paper";

const FIT = "resume-bench:fit";
const saved = (): "wide" | "whole" => {
  try {
    return localStorage.getItem(FIT) === "whole" ? "whole" : "wide";
  } catch {
    return "wide";
  }
};

/** The resume on the cutting mat, with its real page count. Used by the editor and beside each job. */
export function Page({ ws, resume, company, hot, onHot, onPick }: { ws: Workspace; resume: Resume; company?: string; hot?: string | null; onHot?: (id: string | null) => void; onPick?: (id: string) => void }) {
  const { doc, refs } = resolveWithRefs(ws, resume);
  const { made, failed, busy } = usePdf(doc);
  const [room, setRoom] = useState(0);
  const [fit, setFit] = useState(saved);
  const [fitting, setFitting] = useState(false);
  const left = placeholders(doc);
  const look = (fn: (l: Resume["look"]) => void) =>
    update((w) => {
      const r = w.resumes.find((x) => x.id === resume.id)!;
      fn(r.look);
      r.updatedAt = today();
    });

  const shrink = async () => {
    setFitting(true);
    const { makePdf } = await import("../pdf");
    let size = resume.look.size;
    while (size > 9) {
      size -= 0.5;
      if ((await makePdf({ ...doc, look: { ...doc.look, size } })).pages === 1) {
        look((l) => void (l.size = size));
        say(`Text is now ${size} pt`, true);
        setFitting(false);
        return;
      }
    }
    setFitting(false);
    say(`Too long even at 9 pt. Take off about ${Math.max(1, -room)} lines.`);
  };

  const pages = made?.pages ?? 0;
  const detail = !made ? "" : pages === 1 ? (room >= 2 ? `about ${room} lines free` : "full") : room < 0 && pages === 2 ? `about ${-room} line${room === -1 ? "" : "s"} over` : "";
  return (
    <div className="mat" data-tour="page">
      <div className="tools">
        <p className="count" role="status" data-over={pages > 1 || undefined}>
          {failed ? (
            "The PDF couldn't be made. Reload the page and try again."
          ) : !made ? (
            "Counting pages"
          ) : (
            <>
              <b>{pages} page{pages > 1 ? "s" : ""}</b>
              {detail && <span>{detail}</span>}
              {left.length > 0 && <span>{left.length} [note]{left.length > 1 ? "s" : ""} to finish</span>}
            </>
          )}
        </p>
        {pages > 1 && resume.look.size > 9 && <button type="button" disabled={fitting} onClick={() => void shrink()}>Shrink to 1 page</button>}
        <IconButton icon={fit === "wide" ? "whole" : "wide"} label={fit === "wide" ? "Show the whole page" : "Fill the width"} onClick={() => {
          const next = fit === "wide" ? "whole" : "wide";
          setFit(next);
          try { localStorage.setItem(FIT, next); } catch {}
        }} />
        <Menu label="Typeface, size and paper">
          <Choice label="Typeface" value={resume.look.font} onChange={(v) => look((l) => void (l.font = v))} options={[["sans", "Source Sans"], ["serif", "Source Serif"]]} />
          <Choice label="Text size" value={String(resume.look.size)} onChange={(v) => look((l) => void (l.size = Number(v)))} options={["9", "9.5", "10", "10.5", "11", "11.5", "12"].map((n): [string, string] => [n, `${n} pt`])} />
          <Choice label="Paper" value={resume.look.paper} onChange={(v) => look((l) => void (l.paper = v))} options={[["LETTER", "US Letter"], ["A4", "A4"]]} />
        </Menu>
        <button type="button" onClick={() => void copy(plainText(doc), "Copied as plain text")}>Copy text</button>
        <button
          type="button"
          className="main"
          disabled={!made || busy}
          onClick={() => {
            download(fileName(doc.name || "Resume", company ?? "", "Resume") + ".pdf", made!.blob);
            say(left.length ? `Downloaded, with ${left.length} unfinished [note]${left.length > 1 ? "s" : ""} still in it` : "PDF downloaded");
          }}
        >
          Download PDF
        </button>
      </div>
      <Paper doc={doc} refs={refs} hot={hot} onHot={onHot} onPick={onPick} onRoom={setRoom} fit={fit} />
    </div>
  );
}
