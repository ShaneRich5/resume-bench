import { z } from "zod";

/* The saved format. Every file the app reads (browser storage, a restored zip, an example) goes
   through these schemas, so a damaged file is refused instead of half-loaded. */

const text = z.string().default("");
const id = z.string().min(1);

export const ROLE_KINDS = ["work", "project", "education", "volunteer"] as const;
export type RoleKind = (typeof ROLE_KINDS)[number];
export const KIND_LABEL: Record<RoleKind, string> = {
  work: "Experience",
  project: "Projects",
  education: "Education",
  volunteer: "Volunteering",
};

export const Role = z.object({
  id,
  kind: z.enum(ROLE_KINDS),
  title: text,
  org: text,
  place: text,
  start: text,
  end: text,
});

/** One accomplishment. `facts` is what is true; `wordings` are ways of saying it. */
export const Block = z.object({
  id,
  roleId: id,
  facts: text,
  skills: z.array(z.string()).default([]),
  wordings: z.array(z.object({ id, text: z.string() })).min(1),
});

export const Pick = z.object({ blockId: id, wordingId: id });

export const Section = z.discriminatedUnion("type", [
  z.object({
    id,
    type: z.literal("roles"),
    title: text,
    hidden: z.boolean().default(false),
    entries: z.array(z.object({ roleId: id, picks: z.array(Pick) })),
  }),
  z.object({
    id,
    type: z.literal("lines"),
    title: text,
    hidden: z.boolean().default(false),
    lines: z.array(z.object({ id, label: text, text, hidden: z.boolean().default(false) })),
  }),
]);

export const Look = z.object({
  font: z.enum(["sans", "serif"]).default("sans"),
  size: z.number().min(8).max(13).default(10),
  paper: z.enum(["LETTER", "A4"]).default("LETTER"),
});

export const Resume = z.object({
  id,
  name: text,
  headline: text,
  summary: text,
  sections: z.array(Section),
  look: Look,
  updatedAt: text,
});

export const JOB_STATUSES = ["interested", "applied", "interviewing", "offer", "closed"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];
export const STATUS_LABEL: Record<JobStatus, string> = {
  interested: "Interested",
  applied: "Applied",
  interviewing: "Interviewing",
  offer: "Offer",
  closed: "Closed",
};

export const Suggestion = z.object({
  id,
  type: z.enum(["reword", "add", "remove", "summary"]),
  blockId: z.string().optional(),
  text: z.string().optional(),
  reason: text,
  state: z.enum(["open", "accepted", "rejected"]).default("open"),
});

export const Job = z.object({
  id,
  company: text,
  title: text,
  url: text,
  posting: text,
  deadline: text,
  status: z.enum(JOB_STATUSES).default("interested"),
  resumeId: z.string().nullable().default(null),
  notes: text,
  createdAt: text,
  /** Which block each short label in the last prompt stood for. */
  asked: z.array(z.string()).default([]),
  suggestions: z.array(Suggestion).default([]),
  gaps: z.array(z.string()).default([]),
});

/** A resume with every reference replaced by its text. This is what gets drawn, exported and frozen. */
export const Resolved = z.object({
  name: text,
  headline: text,
  contact: z.array(z.string()),
  summary: text,
  sections: z.array(
    z.object({
      title: text,
      entries: z
        .array(z.object({ title: text, org: text, place: text, dates: text, bullets: z.array(z.string()) }))
        .default([]),
      lines: z.array(z.object({ label: text, text })).default([]),
    }),
  ),
  look: Look,
});

export const Sent = z.object({
  id,
  jobId: id,
  resumeName: text,
  date: text,
  doc: Resolved,
});

export const Workspace = z.object({
  format: z.literal("resume-bench"),
  version: z.literal(1),
  profile: z.object({ name: text, headline: text, contact: z.array(z.string()).default([]) }),
  roles: z.array(Role),
  blocks: z.array(Block),
  resumes: z.array(Resume),
  jobs: z.array(Job),
  sent: z.array(Sent),
  lastBackup: z.string().nullable().default(null),
});

export type Role = z.infer<typeof Role>;
export type Block = z.infer<typeof Block>;
export type Pick = z.infer<typeof Pick>;
export type Section = z.infer<typeof Section>;
export type RolesSection = Extract<Section, { type: "roles" }>;
export type LinesSection = Extract<Section, { type: "lines" }>;
export type Resume = z.infer<typeof Resume>;
export type Suggestion = z.infer<typeof Suggestion>;
export type Job = z.infer<typeof Job>;
export type Resolved = z.infer<typeof Resolved>;
export type Sent = z.infer<typeof Sent>;
export type Workspace = z.infer<typeof Workspace>;

export const uid = (prefix = "") => prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 10);

/** Today in the person's own time zone. */
export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function emptyWorkspace(): Workspace {
  return {
    format: "resume-bench",
    version: 1,
    profile: { name: "", headline: "", contact: [] },
    roles: [],
    blocks: [],
    resumes: [],
    jobs: [],
    sent: [],
    lastBackup: null,
  };
}

export const isEmpty = (w: Workspace) =>
  !w.profile.name && !w.roles.length && !w.blocks.length && !w.resumes.length && !w.jobs.length;

export const dates = (r: Pick2) => [r.start, r.end].filter(Boolean).join(" – ");
type Pick2 = { start: string; end: string };

export const blockText = (b: Block, wordingId?: string) =>
  (b.wordings.find((w) => w.id === wordingId) ?? b.wordings[0]!).text;

export function newResume(w: Workspace, name = "My resume"): Resume {
  const kinds = ROLE_KINDS.filter((k) => w.roles.some((r) => r.kind === k));
  return {
    id: uid("r"),
    name,
    headline: w.profile.headline,
    summary: "",
    sections: [
      ...kinds.map(
        (k): Section => ({
          id: uid("s"),
          type: "roles",
          title: KIND_LABEL[k],
          hidden: false,
          entries: w.roles
            .filter((r) => r.kind === k)
            .map((r) => ({
              roleId: r.id,
              picks: w.blocks.filter((b) => b.roleId === r.id).map((b) => ({ blockId: b.id, wordingId: b.wordings[0]!.id })),
            })),
        }),
      ),
      { id: uid("s"), type: "lines", title: "Skills", hidden: false, lines: [{ id: uid("l"), label: "", text: "", hidden: false }] },
    ],
    look: { font: "sans", size: 10, paper: "LETTER" },
    updatedAt: today(),
  };
}

export const resolve = (w: Workspace, r: Resume): Resolved => resolveWithRefs(w, r).doc;

/** Also says which block each printed bullet came from: refs[section][entry][bullet]. */
export function resolveWithRefs(w: Workspace, r: Resume): { doc: Resolved; refs: string[][][] } {
  const refs: string[][][] = [];
  const sections: Resolved["sections"] = [];
  for (const s of r.sections) {
    if (s.hidden) continue;
    if (s.type === "lines") {
      const lines = s.lines.filter((l) => !l.hidden && (l.label.trim() || l.text.trim())).map(({ label, text }) => ({ label, text }));
      if (!lines.length) continue;
      sections.push({ title: s.title, entries: [], lines });
      refs.push([]);
      continue;
    }
    const entries: Resolved["sections"][number]["entries"] = [];
    const ids: string[][] = [];
    for (const e of s.entries) {
      const role = w.roles.find((x) => x.id === e.roleId);
      if (!role) continue;
      const kept = e.picks.flatMap((p) => {
        const b = w.blocks.find((x) => x.id === p.blockId);
        const text = b ? blockText(b, p.wordingId).trim() : "";
        return text ? [{ id: p.blockId, text }] : [];
      });
      entries.push({ title: role.title, org: role.org, place: role.place, dates: dates(role), bullets: kept.map((k) => k.text) });
      ids.push(kept.map((k) => k.id));
    }
    if (!entries.length) continue;
    sections.push({ title: s.title, entries, lines: [] });
    refs.push(ids);
  }
  return {
    refs,
    doc: {
      name: w.profile.name,
      headline: r.headline,
      contact: w.profile.contact.filter((c) => c.trim()),
      summary: r.summary.trim(),
      look: { ...r.look },
      sections,
    },
  };
}

export function plainText(d: Resolved): string {
  const out: string[] = [d.name, d.headline, d.contact.join(" | ")].filter(Boolean);
  if (d.summary) out.push("", d.summary);
  for (const s of d.sections) {
    out.push("", s.title.toUpperCase());
    for (const e of s.entries) {
      out.push("", [[e.title, e.org].filter(Boolean).join(", "), e.place, e.dates].filter(Boolean).join(" | "));
      for (const b of e.bullets) out.push("- " + b);
    }
    for (const l of s.lines) out.push([l.label, l.text].filter(Boolean).join(": "));
  }
  return out.join("\n");
}

/** Unfinished `[like this]` notes left in the text. */
export const placeholders = (d: Resolved) => plainText(d).match(/\[[^\]\n]{1,120}\]/g) ?? [];

/* ---- changes shared by the editor and the suggestion list ---- */

/** Puts a block on a resume, creating the role entry or section if the resume has none for it. */
export function addPick(w: Workspace, resume: Resume, blockId: string, wordingId?: string): void {
  const block = w.blocks.find((b) => b.id === blockId);
  const role = block && w.roles.find((r) => r.id === block.roleId);
  if (!block || !role) return;
  const pick = { blockId, wordingId: wordingId ?? block.wordings[0]!.id };
  const roleSections = resume.sections.filter((s): s is RolesSection => s.type === "roles");
  for (const s of roleSections)
    for (const e of s.entries) {
      const found = e.picks.find((p) => p.blockId === blockId);
      if (found) {
        if (wordingId) found.wordingId = wordingId;
        return;
      }
    }
  const entry = roleSections.flatMap((s) => s.entries).find((e) => e.roleId === role.id);
  if (entry) {
    entry.picks.push(pick);
    return;
  }
  const kindOf = (s: RolesSection) => w.roles.find((r) => r.id === s.entries[0]?.roleId)?.kind;
  const home = roleSections.find((s) => kindOf(s) === role.kind) ?? roleSections.find((s) => s.title === KIND_LABEL[role.kind]);
  if (home) home.entries.push({ roleId: role.id, picks: [pick] });
  else
    resume.sections.unshift({
      id: uid("s"),
      type: "roles",
      title: KIND_LABEL[role.kind],
      hidden: false,
      entries: [{ roleId: role.id, picks: [pick] }],
    });
}

export function removePick(resume: Resume, blockId: string): void {
  for (const s of resume.sections)
    if (s.type === "roles") for (const e of s.entries) e.picks = e.picks.filter((p) => p.blockId !== blockId);
}

export const pickedIds = (r: Resume | undefined) =>
  new Set(r?.sections.flatMap((s) => (s.type === "roles" ? s.entries.flatMap((e) => e.picks.map((p) => p.blockId)) : [])) ?? []);

export const usedBy = (w: Workspace, blockId: string, wordingId?: string) =>
  w.resumes.filter((r) =>
    r.sections.some((s) => s.type === "roles" && s.entries.some((e) => e.picks.some((p) => p.blockId === blockId && (!wordingId || p.wordingId === wordingId)))),
  );

/** Applies one accepted suggestion to the resume it was written for. */
export function applySuggestion(w: Workspace, resume: Resume, s: Suggestion): void {
  if (s.type === "summary") resume.summary = s.text ?? resume.summary;
  if (!s.blockId) return;
  if (s.type === "remove") removePick(resume, s.blockId);
  if (s.type === "add") addPick(w, resume, s.blockId);
  if (s.type === "reword" && s.text) {
    const block = w.blocks.find((b) => b.id === s.blockId);
    if (!block) return;
    let wording = block.wordings.find((x) => x.text.trim() === s.text!.trim());
    if (!wording) block.wordings.push((wording = { id: uid("w"), text: s.text.trim() }));
    addPick(w, resume, block.id, wording.id);
  }
}
