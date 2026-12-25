import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { Block, Job, Resume, Role, Sent, Workspace, emptyWorkspace, plainText, today, uid, type Section } from "./model";

/* The folder layout. One file per thing, so each edit is a small, readable change in Git:

   workspace.json            name, contact details, roles
   blocks/*.json             one accomplishment each
   resumes/*.json            working drafts
   jobs/<job>/job.json       a job post, with posting.md beside it
   sent/<date>-<job>/        resume.json, resume.txt and resume.pdf exactly as sent            */

const slug = (s: string, fallback: string) =>
  s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[łŁ]/g, "l").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "") || fallback;

const json = (v: unknown) => strToU8(JSON.stringify(v, null, 2) + "\n");

const README = `# My resume data

Made with Resume Bench. To open it again, choose Your data, then Restore, and pick this zip.

This folder holds your contact details and job search. If you put it in a Git repository, keep the
repository private. A fork of a public repository is always public, so make a new private one instead.
`;

export function toFolder(w: Workspace, pdfs: Map<string, Uint8Array> = new Map()): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = { "README.md": strToU8(README) };
  const put = (dir: string, name: string, ext: string, data: Uint8Array) => {
    let path = `${dir}/${name}${ext}`;
    for (let n = 2; path in out; n++) path = `${dir}/${name}-${n}${ext}`;
    out[path] = data;
  };
  const { format, version, profile, roles, lastBackup } = w;
  out["workspace.json"] = json({ format, version, profile, roles, lastBackup });
  for (const b of w.blocks) put("blocks", slug(b.wordings[0]!.text.split(/\s+/).slice(0, 7).join(" "), "block"), ".json", json(b));
  for (const r of w.resumes) put("resumes", slug(r.name, "resume"), ".json", json(r));
  const taken = new Set<string>();
  const folder = (dir: string, name: string) => {
    let d = `${dir}/${name}`;
    for (let n = 2; taken.has(d); n++) d = `${dir}/${name}-${n}`;
    taken.add(d);
    return d;
  };
  const jobSlug = (j: Job | undefined) => slug([j?.company, j?.title].filter(Boolean).join(" "), "job");
  for (const j of w.jobs) {
    const d = folder("jobs", jobSlug(j));
    const { posting, ...rest } = j;
    out[`${d}/job.json`] = json(rest);
    out[`${d}/posting.md`] = strToU8(posting);
  }
  for (const s of w.sent) {
    const d = folder("sent", `${s.date}-${jobSlug(w.jobs.find((j) => j.id === s.jobId))}`);
    out[`${d}/resume.json`] = json(s);
    out[`${d}/resume.txt`] = strToU8(plainText(s.doc) + "\n");
    const pdf = pdfs.get(s.id);
    if (pdf) out[`${d}/resume.pdf`] = pdf;
  }
  return out;
}

export const toZip = (w: Workspace, pdfs?: Map<string, Uint8Array>) => zipSync(toFolder(w, pdfs), { level: 6 });

export type Restored = { workspace: Workspace; pdfs: Map<string, Uint8Array>; from: "folder" | "old" };

const NOT_OURS = "That file isn't a Resume Bench backup. Choose the zip you downloaded from Your data.";

export function fromFolder(files: Record<string, Uint8Array>): Restored {
  const rootPath = Object.keys(files).filter((p) => /(^|\/)workspace\.json$/.test(p)).sort((a, b) => a.length - b.length)[0];
  if (!rootPath) throw new Error(NOT_OURS);
  const root = rootPath.slice(0, -"workspace.json".length);
  const at = (re: RegExp) => Object.keys(files).filter((p) => p.startsWith(root) && re.test(p.slice(root.length))).sort();
  const read = (p: string): any => {
    try {
      return JSON.parse(strFromU8(files[p]!));
    } catch {
      throw new Error(`${p.slice(root.length)} in that backup is damaged, so nothing was restored.`);
    }
  };
  const parse = <T,>(schema: { safeParse(v: unknown): { success: boolean; data?: T } }, p: string, v: unknown): T => {
    const r = schema.safeParse(v);
    if (!r.success) throw new Error(`${p.slice(root.length)} in that backup is damaged, so nothing was restored.`);
    return r.data as T;
  };
  const pdfs = new Map<string, Uint8Array>();
  const sent = at(/^sent\/[^/]+\/resume\.json$/).map((p) => {
    const s = parse(Sent, p, read(p));
    const pdf = files[p.replace(/\.json$/, ".pdf")];
    if (pdf) pdfs.set(s.id, pdf);
    return s;
  });
  const workspace = parse(Workspace, rootPath, {
    ...read(rootPath),
    blocks: at(/^blocks\/[^/]+\.json$/).map((p) => parse(Block, p, read(p))),
    resumes: at(/^resumes\/[^/]+\.json$/).map((p) => parse(Resume, p, read(p))),
    jobs: at(/^jobs\/[^/]+\/job\.json$/).map((p) => {
      const posting = files[p.replace(/job\.json$/, "posting.md")];
      return parse(Job, p, { ...read(p), posting: posting ? strFromU8(posting) : "" });
    }),
    sent,
  });
  return { workspace, pdfs, from: "folder" };
}

/* ---- backups from the first Resume Bench page ---- */

const KIND: Record<string, Role["kind"]> = { experience: "work", projects: "project", education: "education" };
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function fromOldBackup(data: any): Workspace {
  const list: any[] = Array.isArray(data) ? data : data?.resumes;
  if (!Array.isArray(list) || !list.some((r) => Array.isArray(r?.sections))) throw new Error(NOT_OURS);
  const w = emptyWorkspace();
  for (const r of list) {
    if (!Array.isArray(r?.sections)) continue;
    w.profile.name ||= str(r.fullName);
    w.profile.headline ||= str(r.headline);
    if (!w.profile.contact.length) w.profile.contact = str(r.contact).split(/\s*[·|]\s*/).filter(Boolean);
    let summary = "";
    const sections: Section[] = [];
    for (const s of r.sections) {
      const items: any[] = Array.isArray(s?.items) ? s.items : [];
      if (s?.type === "text") {
        if (!s.hidden) summary = [summary, str(s.text)].filter(Boolean).join("\n");
      } else if (s?.type === "entries") {
        const entries = items.map((e) => {
          const [start = "", end = ""] = str(e.dates).split(/\s+[–—-]\s+|\s*[–—]\s*/);
          const kind = KIND[s.kind] ?? "work";
          const same = (x: Role) => x.kind === kind && x.title === str(e.title) && x.org === str(e.org) && x.start === start && x.end === end;
          let role = w.roles.find(same);
          if (!role) w.roles.push((role = Role.parse({ id: uid("p"), kind, title: str(e.title), org: str(e.org), start, end })));
          const picks = (Array.isArray(e.bullets) ? e.bullets : []).flatMap((b: any) => {
            const text = str(b?.text).trim();
            if (!text) return [];
            let block = w.blocks.find((x) => x.roleId === role!.id && x.wordings[0]!.text === text);
            if (!block) w.blocks.push((block = { id: uid("b"), roleId: role!.id, facts: "", skills: [], wordings: [{ id: uid("w"), text }] }));
            return b.hidden ? [] : [{ blockId: block.id, wordingId: block.wordings[0]!.id }];
          });
          return { hidden: !!e.hidden, roleId: role.id, picks };
        });
        sections.push({ id: uid("s"), type: "roles", title: str(s.title), hidden: !!s.hidden, entries: entries.filter((e) => !e.hidden).map(({ roleId, picks }) => ({ roleId, picks })) });
      } else if (s?.type === "lines") {
        sections.push({
          id: uid("s"),
          type: "lines",
          title: str(s.title),
          hidden: !!s.hidden,
          lines: items.map((l) => ({ id: uid("l"), label: str(l?.label).replace(/:\s*$/, ""), text: str(l?.text), hidden: !!l?.hidden })),
        });
      }
    }
    w.resumes.push({
      id: uid("r"),
      name: [str(r.label), str(r.target)].filter(Boolean).join(", ") || "Imported resume",
      headline: str(r.headline),
      summary,
      sections,
      look: { font: "sans", size: 10, paper: "LETTER" },
      updatedAt: today(new Date(Number(r.updatedAt) || Date.now())),
    });
  }
  return Workspace.parse(w);
}

export async function restore(file: File): Promise<Restored> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(bytes, { filter: (f) => f.originalSize < 25_000_000 });
    } catch {
      throw new Error("That zip is damaged and can't be opened.");
    }
    return fromFolder(files);
  }
  let data: unknown;
  try {
    data = JSON.parse(strFromU8(bytes));
  } catch {
    throw new Error(NOT_OURS);
  }
  return { workspace: fromOldBackup(data), pdfs: new Map(), from: "old" };
}

export const fileName = (...parts: string[]) =>
  parts.map((p) => p.replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim()).filter(Boolean).join(" - ");

export function download(name: string, data: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}
