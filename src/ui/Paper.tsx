import { useEffect, useRef, useState } from "react";
import type { Resolved } from "../model";
import type { Made } from "../pdf";

const PX = 96 / 72;
const SIZE = { LETTER: [612, 792], A4: [595.28, 841.89] } as const;

/** Draws a resume on screen with the same measurements as the PDF, scaled to fit. */
export function Paper({ doc }: { doc: Resolved }) {
  const wrap = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ scale: 1, height: 0 });
  const [w, h] = SIZE[doc.look.paper];
  useEffect(() => {
    const fit = () => {
      if (!wrap.current || !sheet.current) return;
      const scale = Math.min(1.15, wrap.current.clientWidth / (w * PX));
      setBox({ scale, height: sheet.current.offsetHeight * scale });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(wrap.current!);
    ro.observe(sheet.current!);
    return () => ro.disconnect();
  }, [w]);
  const mark = (t: string) =>
    t.split(/(\[[^\]\n]{1,120}\])/g).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p));
  return (
    <div className="paper-wrap" ref={wrap} style={{ height: box.height || undefined }}>
      <div
        ref={sheet}
        className={`paper ${doc.look.font}`}
        style={{ width: w * PX, minHeight: h * PX, fontSize: doc.look.size * PX, transform: `scale(${box.scale})` }}
      >
        <h1>{doc.name || <i className="ghost">Your name</i>}</h1>
        {doc.headline && <p className="headline">{mark(doc.headline)}</p>}
        {doc.contact.length > 0 && <p className="contact">{doc.contact.join("  |  ")}</p>}
        {doc.summary && <p className="summary">{mark(doc.summary)}</p>}
        {doc.sections.map((s, i) => (
          <section key={i}>
            <h2>{s.title}</h2>
            {s.entries.map((e, j) => (
              <div className="entry" key={j}>
                <div className="row">
                  <span>
                    <b>{e.title}</b>
                    {e.org && `${e.title ? ", " : ""}${e.org}`}
                    {e.place && `, ${e.place}`}
                  </span>
                  <span className="side">{e.dates}</span>
                </div>
                {e.bullets.length > 0 && (
                  <ul>
                    {e.bullets.map((b, k) => (
                      <li key={k}>{mark(b)}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            {s.lines.map((l, j) => (
              <p className="line" key={j}>
                {l.label && <b>{l.label.replace(/:\s*$/, "")}{l.text && ": "}</b>}
                {mark(l.text)}
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

/** Makes the PDF shortly after the last change, so the page count shown is the real one. */
export function usePdf(doc: Resolved | undefined): { made?: Made; failed: boolean; busy: boolean } {
  const key = doc ? JSON.stringify(doc) : "";
  const [got, setGot] = useState<{ key: string; made?: Made; failed: boolean }>({ key: "", failed: false });
  useEffect(() => {
    if (!doc) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const made = await (await import("../pdf")).makePdf(doc);
        if (live) setGot({ key, made, failed: false });
      } catch (e) {
        console.error(e);
        if (live) setGot({ key, failed: true });
      }
    }, 600);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key]);
  return { made: got.key === key ? got.made : undefined, failed: got.key === key && got.failed, busy: got.key !== key };
}
