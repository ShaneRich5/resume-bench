import { describe, expect, it } from "vitest";
import { buildAsk, checkSuggestion, readReply, unsupported } from "../src/assist";
import { EXAMPLES } from "../src/examples";
import { fromFolder, fromOldBackup, toFolder, toZip } from "../src/files";
import { matchJob, mentions, postingTerms } from "../src/match";
import { applySuggestion, blockText, pickedIds, plainText, resolve, resolveWithRefs } from "../src/model";
import { unzipSync } from "fflate";

const eng = () => EXAMPLES[0]!.make();

describe("versions", () => {
  it("keeps what was sent when a block changes later", () => {
    const w = eng();
    const before = plainText(w.sent[0]!.doc);
    w.blocks[0]!.wordings[0]!.text = "Changed afterwards.";
    w.profile.name = "Someone Else";
    expect(plainText(w.sent[0]!.doc)).toBe(before);
    expect(plainText(resolve(w, w.resumes[1]!))).toContain("Changed afterwards.");
  });
});

describe("matching", () => {
  it("finds whole terms only", () => {
    expect(mentions("We use Java and C++.", "java")).toBe(true);
    expect(mentions("We use JavaScript.", "java")).toBe(false);
    expect(mentions("We use C++.", "C#")).toBe(false);
    expect(mentions("Write Go services", "go")).toBe(true);
    expect(mentions("Willing to go on site", "go")).toBe(false);
    expect(mentions("Built an API", "apis")).toBe(true);
    expect(mentions("Node.js experience", "node.js")).toBe(true);
  });
  it("sorts terms into on the resume, in the library, and missing", () => {
    const w = eng();
    const job = w.jobs[0]!;
    const m = matchJob(w, job, w.resumes.find((r) => r.id === job.resumeId));
    expect(m.onResume.map((s) => s.toLowerCase())).toContain("laravel");
    expect(m.inLibrary.map((x) => x.term.toLowerCase())).toEqual(expect.arrayContaining(["documentation", "accessibility", "postgresql"]));
    expect(m.missing.map((s) => s.toLowerCase())).toEqual(expect.arrayContaining(["kubernetes", "aws", "hipaa"]));
  });
  it("leaves ordinary capitalised words out", () => {
    const t = postingTerms("Join our Team on Monday. You will use Datadog.", [], "").map((x) => x.toLowerCase());
    expect(t).toEqual(["datadog"]);
  });
});

describe("matching an office job", () => {
  it("skips place names and the job's own title, and keeps the post's spelling", () => {
    const w = EXAMPLES[1]!.make();
    const m = matchJob(w, w.jobs[0]!, w.resumes[0]);
    const all = [...m.onResume, ...m.inLibrary.map((x) => x.term), ...m.missing];
    for (const no of ["Long", "Island", "City", "Long Island City", "Administrative", "Assistant", "hiring"]) expect(all).not.toContain(no);
    expect(all).toEqual(expect.arrayContaining(["Spanish", "QuickBooks", "Microsoft Office", "Excel", "customer service"]));
  });
  it("keeps a two-word product together", () => {
    expect(postingTerms("You will use Google Cloud and Snowflake daily.", [])).toEqual(["Google Cloud", "Snowflake"]);
  });
});

describe("fact check", () => {
  const source = "Pages went from 30 to 20 a month. Two engineers. Used Laravel and GitHub Actions. 40,000 invoices.";
  it("passes text the facts support", () => {
    expect(unsupported("Cut pages from 30 to 20 a month with 2 engineers using GitHub Actions.", source)).toEqual([]);
    expect(unsupported("Processed 40000 invoices.", source)).toEqual([]);
  });
  it("questions new numbers, words for numbers and tools", () => {
    expect(unsupported("Cut pages by 45%.", source)).toEqual(["45%"]);
    expect(unsupported("Led five engineers.", source)).toEqual(["five"]);
    expect(unsupported("Ran it on Kubernetes.", source)).toEqual(["Kubernetes"]);
    expect(unsupported("Doubled output.", source)).toEqual(["doubled"]);
  });
  it("catches the planted claim in the example and passes the honest one", () => {
    const w = eng();
    const [, honest, planted] = w.jobs[0]!.suggestions;
    expect(checkSuggestion(w, honest!)).toEqual([]);
    expect(checkSuggestion(w, planted!)).toEqual(["Kubernetes"]);
  });
});

describe("copy and paste suggestions", () => {
  it("never puts contact details in the request", () => {
    const w = eng();
    const { prompt } = buildAsk(w, w.jobs[0]!, w.resumes[0]!);
    for (const c of [w.profile.name, ...w.profile.contact]) expect(prompt).not.toContain(c);
  });
  it("reads a fenced reply, drops unknown blocks and applies a change", () => {
    const w = eng();
    const resume = w.resumes[0]!;
    const { asked } = buildAsk(w, w.jobs[0]!, resume);
    const n = asked.indexOf("b-oncall") + 1;
    expect(n).toBeGreaterThan(0);
    const reply = "Sure!\n```json\n" + JSON.stringify({ changes: [
      { type: "add", block: `B${n}`, reason: "on-call" },
      { type: "reword", block: "B1", text: "Rebuilt the quoting service in Laravel.", reason: "short" },
      { type: "reword", block: "B99", text: "nope" },
    ], gaps: ["AWS"] }) + "\n```";
    const r = readReply(reply, asked, w);
    expect(r).toMatchObject({ skipped: 1, gaps: ["AWS"] });
    r.suggestions.forEach((s) => applySuggestion(w, resume, s));
    expect(pickedIds(resume).has("b-oncall")).toBe(true);
    expect(plainText(resolve(w, resume))).toContain("- Rebuilt the quoting service in Laravel.");
    // The other resume keeps its own wording.
    expect(plainText(resolve(w, w.resumes[1]!))).toContain("cutting median response time");
  });
  it("copes with curly quotes and trailing commas, and explains a bad paste", () => {
    const w = eng();
    const { asked } = buildAsk(w, w.jobs[0]!, w.resumes[0]!);
    expect(readReply("{“changes”: [{“type”: “remove”, “block”: “B1”, “reason”: “x”},], “gaps”: []}", asked, w).suggestions).toHaveLength(1);
    expect(() => readReply("I can't help with that.", asked, w)).toThrow(/No suggestions found/);
    expect(() => readReply('{"changes": [{"type": "add"', asked, w)).toThrow();
  });
});

describe("saving to a folder", () => {
  it("round-trips every example, with one file per thing", () => {
    for (const e of EXAMPLES) {
      const w = e.make();
      const pdfs = new Map(w.sent.map((s) => [s.id, new Uint8Array([1, 2, 3])]));
      const back = fromFolder(unzipSync(toZip(w, pdfs)));
      const sort = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
      for (const k of ["blocks", "resumes", "jobs", "sent"] as const)
        expect([...back.workspace[k]].sort(sort)).toEqual([...w[k]].sort(sort));
      expect(back.workspace.profile).toEqual(w.profile);
      expect(back.pdfs.size).toBe(w.sent.length);
      expect(Object.keys(toFolder(w)).filter((p) => p.startsWith("blocks/"))).toHaveLength(w.blocks.length);
    }
  });
  it("refuses a damaged file rather than loading part of it", () => {
    const files = toFolder(eng());
    const p = Object.keys(files).find((x) => x.startsWith("resumes/"))!;
    files[p] = new TextEncoder().encode("{ nope");
    expect(() => fromFolder(files)).toThrow(/damaged/);
    expect(() => fromFolder({ "x.txt": new Uint8Array() })).toThrow(/isn't a Resume Bench backup/);
  });
});

describe("old Resume Bench backups", () => {
  const entry = (bullets: { text: string; hidden: boolean }[]) => ({ title: "Lead", org: "Acme", dates: "2021 – present", hidden: false, bullets });
  const old = { app: "resume-bench", version: 1, resumes: [
    { label: "Base", target: "", fullName: "Sam Lee", headline: "Lead", contact: "NYC · sam@example.com", sections: [
      { kind: "summary", type: "text", title: "Summary", text: "Hello.", hidden: false },
      { kind: "experience", type: "entries", title: "Experience", hidden: false, items: [entry([{ text: "Did A.", hidden: false }, { text: "Did B.", hidden: false }])] },
      { kind: "skills", type: "lines", title: "Skills", hidden: false, items: [{ label: "Tools:", text: "Figma", hidden: false }] } ] },
    { label: "Copy", target: "Acme", fullName: "Sam Lee", headline: "Lead", contact: "", sections: [
      { kind: "experience", type: "entries", title: "Experience", hidden: false, items: [entry([{ text: "Did A.", hidden: true }, { text: "Did B.", hidden: false }])] } ] },
  ] };
  it("turns repeated bullets into one shared block and keeps hidden ones in the library", () => {
    const w = fromOldBackup(old);
    expect(w.roles).toHaveLength(1);
    expect(w.blocks.map((b) => blockText(b))).toEqual(["Did A.", "Did B."]);
    expect(pickedIds(w.resumes[0]).size).toBe(2);
    expect(pickedIds(w.resumes[1]).size).toBe(1);
    expect(plainText(resolve(w, w.resumes[0]!))).toContain("Tools: Figma");
    expect(w.profile.contact).toEqual(["NYC", "sam@example.com"]);
  });
});

describe("examples", () => {
  it("each has what the walkthrough points at", () => {
    for (const e of EXAMPLES) {
      const w = e.make();
      const job = w.jobs.find((j) => j.status === "interested")!;
      const resume = w.resumes.find((r) => r.id === job.resumeId)!;
      expect(w.blocks.some((b) => !pickedIds(resume).has(b.id)), `${e.id}: something left off`).toBe(true);
      const flags = job.suggestions.map((s) => checkSuggestion(w, s));
      expect(flags.filter((f) => f.length), `${e.id}: exactly one planted claim`).toHaveLength(1);
      const m = matchJob(w, job, resume);
      expect(Math.min(m.onResume.length, m.inLibrary.length, m.missing.length), `${e.id}: all three kinds of match`).toBeGreaterThan(0);
    }
  });
});

describe("linking the page to the editor", () => {
  it("names the block behind every printed bullet", () => {
    for (const e of EXAMPLES) {
      const w = e.make();
      for (const r of w.resumes) {
        const { doc, refs } = resolveWithRefs(w, r);
        expect(refs).toHaveLength(doc.sections.length);
        doc.sections.forEach((s, i) =>
          s.entries.forEach((en, j) =>
            en.bullets.forEach((b, k) => expect(w.blocks.find((x) => x.id === refs[i]![j]![k])!.wordings.map((x) => x.text)).toContain(b)),
          ),
        );
      }
    }
  });
});
