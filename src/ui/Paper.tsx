import { useEffect, useRef, useState } from "react";
import type { Resolved } from "../model";
import type { Made } from "../pdf";

const PX = 96 / 72;
const SIZE = { LETTER: [612, 792], A4: [595.28, 841.89] } as const;
const PAD = 43;

type Props = {
  doc: Resolved;
  /** Which block each bullet came from, to link the page with the editor. */
  refs?: string[][][];
  hot?: string | null;
  onHot?: (id: string | null) => void;
  onPick?: (id: string) => void;
  /** Lines left on the first page. Negative once the text runs past it. */
  onRoom?: (lines: number) => void;
  fit?: "wide" | "whole";
};

/** Draws a resume on screen with the same measurements as the PDF, scaled to fit. */
export function Paper({ doc, refs, hot, onHot, onPick, onRoom, fit = "wide" }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 1, w: 0, h: 0 });
  const [w, h] = SIZE[doc.look.paper];
  useEffect(() => {
    const measure = () => {
      if (!wrap.current || !sheet.current || !text.current) return;
      const wide = wrap.current.clientWidth / (w * PX);
      const pane = wrap.current.closest<HTMLElement>(".mat");
      const tall = pane && fit === "whole" ? Math.max(0.35, (pane.clientHeight - (wrap.current.offsetTop - pane.offsetTop) - 28) / (h * PX)) : Infinity;
      const scale = Math.min(1.2, wide, tall);
      setSize({ scale, w: w * PX * scale, h: sheet.current.offsetHeight * scale });
      onRoom?.(Math.round(((h - PAD * 2) * PX - text.current.offsetHeight) / (doc.look.size * PX * 1.35) - 0.4));
    };
    measure();
    const ro = new ResizeObserver(measure);
    for (const el of [wrap.current!, sheet.current!, text.current!, wrap.current!.closest(".mat")]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [w, h, fit, doc.look.size]);
  const mark = (t: string) => t.split(/(\[[^\]\n]{1,120}\])/g).map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : p));
  return (
    <div className="paper-wrap" ref={wrap}>
      <div className="paper-size" style={{ width: size.w || undefined, height: size.h || undefined }}>
        <div ref={sheet} className={`paper ${doc.look.font}`} style={{ width: w * PX, minHeight: h * PX, fontSize: doc.look.size * PX, transform: `scale(${size.scale})` }}>
          <div ref={text}>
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
                        {e.bullets.map((b, k) => {
                          const id = refs?.[i]?.[j]?.[k];
                          return (
                            <li
                              key={id ?? k}
                              className={id && id === hot ? "hot" : undefined}
                              onMouseEnter={id && onHot ? () => onHot(id) : undefined}
                              onMouseLeave={id && onHot ? () => onHot(null) : undefined}
                              onClick={id && onPick ? () => onPick(id) : undefined}
                              title={id && onPick ? "Edit this line" : undefined}
                            >
                              {mark(b)}
                            </li>
                          );
                        })}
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
    }, 500);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key]);
  // Keep showing the last count while a new one is worked out, so it doesn't flicker.
  return { made: got.made, failed: got.key === key && got.failed, busy: got.key !== key };
}
