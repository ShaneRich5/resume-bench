import { blockText, pickedIds, plainText, resolve, type Block, type Job, type Resume, type Workspace } from "./model";

/* Compares a job post with the library and one resume, with no AI. It looks for known terms, the
   person's own skills, and names and acronyms the post uses. */

const KNOWN = `accessibility|account management|accounting|accounts payable|accounts receivable|administrative support|agile|airtable|analytics|angular|api|apis|appointment scheduling|artificial intelligence|aws|azure|b2b|bookkeeping|branding|budgeting|budgets|business development|c#|c++|calendar management|cash handling|change management|ci/cd|clinical|cloud|coaching|cold calling|communication|compliance|content strategy|contract negotiation|copywriting|crm|css|customer experience|customer service|customer success|data analysis|data entry|data modeling|data pipelines|data visualization|databases|design systems|devops|digital marketing|django|docker|documentation|e-commerce|ehr|electronic health records|email marketing|epic|event planning|excel|express|figma|filing|filament|financial reporting|fintech|flutter|forecasting|front desk|fundraising|gcp|git|github|go|golang|google analytics|google workspace|grant writing|graphql|healthcare|hipaa|hospitality|html|hubspot|human resources|illustrator|indesign|infrastructure|insurance verification|inventory|inventory management|invoicing|java|javascript|jira|kanban|kotlin|kubernetes|laravel|leadership|legal|linux|logistics|looker|machine learning|market research|marketing|medical billing|medical terminology|mentoring|merchandising|microservices|microsoft office|mongodb|mysql|negotiation|next.js|node.js|notion|nursing|office management|onboarding|operations|order processing|outlook|payroll|performance tuning|photography|photoshop|php|pipeline management|point of sale|pos|postgres|postgresql|power bi|powerpoint|presentations|problem solving|procurement|product management|product strategy|program management|project management|prototyping|public speaking|python|quality assurance|quickbooks|rails|react|react native|record keeping|records management|recruiting|redis|reporting|research|retail|roadmap|roadmaps|ruby|rust|saas|safety|sales|salesforce|scheduling|scrum|security|seo|shopify|slack|social media|sop|spanish|spreadsheets|spring boot|sql|stakeholder management|strategic planning|supply chain|swift|system design|tableau|tailwind|team leadership|teaching|technical writing|terraform|testing|time management|training|travel arrangements|troubleshooting|typescript|ui design|unit testing|usability testing|user research|ux|vendor management|visual merchandising|vue|warehouse|web development|wireframing|wordpress|workday|writing|zendesk|zoom`.split("|");

const ORDINARY = new Set(
  `a about across all also an and any apply are as at based be benefits bachelor's bachelors best but by can candidate candidates company day days degree do each equal employer employment experience experienced for from full-time fully great have help how i ideal if in include includes including is it its job join location looking minimum monday must new no not of on opportunity or our part-time per plus position preferred qualifications remote required requirements responsibilities role salary senior skills strong such team than that the their them they this to up us we what when where who why will with within work working years you your friday saturday sunday tuesday wednesday thursday january february march april may june july august september october november december ability able please pay range hybrid office description summary overview duties nice bonus manager lead junior staff`.split(" "),
);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function pattern(term: string): RegExp {
  const t = term.trim();
  const stem = /[a-z]{3}s$/i.test(t) && !/ss$/i.test(t) ? t.slice(0, -1) : t;
  const tail = /[a-z]$/i.test(stem) ? "(?:s|es)?" : "";
  // "Go" and other two-letter words are only a skill when written with a capital.
  const short = t.length <= 2;
  const body = short ? escape(t[0]!.toUpperCase() + t.slice(1)) : escape(stem);
  return new RegExp(`(?<![\\p{L}\\p{N}+#.-])${body}${tail}(?![\\p{L}\\p{N}+#])(?!-[\\p{L}])`, short ? "u" : "iu");
}

/** Whole-term, case-insensitive, and forgiving about a plural "s". */
export const mentions = (haystack: string, term: string): boolean => !!term.trim() && pattern(term).test(haystack);

/** Terms worth covering, most frequent first, written the way the post writes them. */
export function postingTerms(posting: string, own: string[], ignore = ""): string[] {
  const found = new Map<string, string>();
  const add = (t: string) => {
    const key = t.toLowerCase().replace(/s$/, "");
    if (!found.has(key)) found.set(key, t);
  };
  for (const s of own) if (mentions(posting, s)) add(s);
  for (const k of KNOWN) {
    const m = pattern(k).exec(posting);
    if (m) add(m[0]);
  }
  // Tools and acronyms the list doesn't know: capitalised words inside a sentence, kept together
  // when they run on ("Google Cloud"). Place names and the job's own title and company are left out.
  const skip = new Set(ignore.toLowerCase().split(/[^\p{L}\p{N}]+/u));
  const word = "\\p{Lu}[\\p{L}\\p{N}+#.]*[\\p{L}\\p{N}+#]";
  for (const m of posting.matchAll(new RegExp(`(?<=[\\p{Ll}\\p{N},;/(]\\s?)\\b${word}(?: ${word})*`, "gu"))) {
    const before = posting.slice(0, m.index);
    const after = posting.slice(m.index + m[0].length);
    if (/^\s+(office|area|location|store|region|campus|headquarters|community|team)\b/i.test(after) || /\b(based|located|live|living|offices?|near)( in| at)?\s+$/i.test(before)) continue;
    const words = m[0].split(" ").filter((w) => !ORDINARY.has(w.toLowerCase()) && !skip.has(w.toLowerCase()));
    const term = words.join(" ");
    if (term.length > 1 && m[0].includes(term) && (words.length > 1 || ![...found.values()].some((f) => mentions(term, f)))) add(term);
  }
  // Keep "React Native" and drop the "React" inside it only when "React" is never used alone.
  const list = [...found.values()].filter((t) => {
    const longer = [...found.values()].filter((o) => o.length > t.length && o.toLowerCase().includes(t.toLowerCase()));
    if (!longer.length) return true;
    const without = longer.reduce((p, o) => p.replace(new RegExp(escape(o), "giu"), " "), posting);
    return mentions(without, t);
  });
  const count = (t: string) => posting.toLowerCase().split(t.toLowerCase()).length;
  return list.sort((a, b) => count(b) - count(a)).slice(0, 30);
}

export const blockSource = (w: Workspace, b: Block) => {
  const role = w.roles.find((r) => r.id === b.roleId);
  return [b.facts, ...b.wordings.map((x) => x.text), b.skills.join(", "), role?.title, role?.org, role?.place, role?.start, role?.end]
    .filter(Boolean)
    .join("\n");
};

export type Match = {
  onResume: string[];
  inLibrary: { term: string; blocks: Block[] }[];
  missing: string[];
};

export function matchJob(w: Workspace, job: Job, resume: Resume | undefined): Match {
  const own = [...new Set(w.blocks.flatMap((b) => b.skills))];
  const terms = postingTerms(job.posting, own, `${job.company} ${job.title}`);
  const resumeText = resume ? plainText(resolve(w, resume)) : "";
  const used = pickedIds(resume);
  const out: Match = { onResume: [], inLibrary: [], missing: [] };
  for (const term of terms) {
    if (mentions(resumeText, term)) {
      out.onResume.push(term);
      continue;
    }
    const blocks = w.blocks.filter((b) => mentions(blockSource(w, b), term));
    if (blocks.length) out.inLibrary.push({ term, blocks: blocks.sort((a, b) => Number(used.has(a.id)) - Number(used.has(b.id))) });
    else out.missing.push(term);
  }
  return out;
}

/** Blocks not on the resume that share the most terms with the post. */
export function shortlist(w: Workspace, job: Job, resume: Resume, max = 12): Block[] {
  const used = pickedIds(resume);
  const terms = postingTerms(job.posting, [...new Set(w.blocks.flatMap((b) => b.skills))], `${job.company} ${job.title}`);
  return w.blocks
    .filter((b) => !used.has(b.id) && blockText(b).trim())
    .map((b) => ({ b, score: terms.filter((t) => mentions(blockSource(w, b), t)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.b);
}
