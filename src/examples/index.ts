import { Workspace, newResume, resolve, removePick, type Block, type Role } from "../model";

/* Made-up people and companies. To add an example, write another entry here. */

type Seed = {
  id: string;
  label: string;
  about: string;
  profile: Workspace["profile"];
  roles: (Omit<Role, "id"> & { id: string; blocks: { id: string; text: string; also?: string; facts: string; skills: string[] }[] })[];
  finish: (w: Workspace) => void;
};

const SEEDS: Seed[] = [
  {
    id: "engineer",
    label: "Backend engineer",
    about: "Two jobs, a side project, and a senior role to tailor for",
    profile: {
      name: "Zoë Marlowe",
      headline: "Backend Engineer",
      contact: ["Queens, NY", "zoe.marlowe@example.com", "(555) 010-0142", "github.com/example"],
    },
    roles: [
      {
        id: "p-harbor", kind: "work", title: "Software Engineer II", org: "Harborline Freight", place: "New York, NY", start: "Mar 2023", end: "Present",
        blocks: [
          { id: "b-quotes", text: "Rebuilt the quoting service in Laravel, cutting median response time from 1.8 seconds to 240 ms.", also: "Led the rewrite of a slow quoting service in Laravel, bringing median response time down to 240 ms.", facts: "Median went from 1.8 s to 240 ms. PHP 8, Laravel, Redis cache. I led it with one other engineer. Took 4 months.", skills: ["Laravel", "PHP", "Redis", "performance tuning"] },
          { id: "b-queue", text: "Moved invoice generation to background queues so month-end runs finish in 12 minutes instead of 3 hours.", facts: "About 40,000 invoices a month. Laravel queues with Redis. Used to block the database.", skills: ["Laravel", "Redis", "MySQL"] },
          { id: "b-oncall", text: "Wrote the on-call runbook and cut repeat pages by a third over two quarters.", facts: "Pages went from 30 to 20 a month. Runbook has 18 entries. Added alerts in Datadog.", skills: ["Datadog", "documentation"] },
          { id: "b-mentor", text: "Mentored two junior engineers through their first production launches.", facts: "Weekly pairing for 6 months. Both were promoted within the year.", skills: ["mentoring", "code review"] },
        ],
      },
      {
        id: "p-tall", kind: "work", title: "Web Developer", org: "Tallgrass Credit Union", place: "Remote", start: "Jun 2020", end: "Feb 2023",
        blocks: [
          { id: "b-portal", text: "Built the member document portal used by 22,000 people to sign and download statements.", facts: "Vue front end, Laravel API. 22,000 active members at launch. Passed an outside security review.", skills: ["Vue", "Laravel", "security"] },
          { id: "b-a11y", text: "Brought the public site to WCAG 2.1 AA, clearing 140 accessibility issues.", facts: "140 issues from an outside audit. Finished in 5 months. Worked with a screen reader user on testing.", skills: ["accessibility", "HTML", "CSS"] },
          { id: "b-tests", text: "Introduced automated tests and took coverage of the payments code from 0 to 70%.", facts: "PHPUnit and GitHub Actions. Payments code only.", skills: ["PHPUnit", "GitHub Actions", "testing"] },
        ],
      },
      {
        id: "p-pantry", kind: "project", title: "Pantry Routes", org: "Volunteer project", place: "", start: "2025", end: "",
        blocks: [
          { id: "b-routes", text: "Made a route planner that groups food pantry deliveries by neighborhood for 15 volunteer drivers.", facts: "React and TypeScript, Postgres on the back end. 15 drivers, about 90 stops a week.", skills: ["React", "TypeScript", "PostgreSQL"] },
        ],
      },
      {
        id: "p-school", kind: "education", title: "B.S. Computer Science", org: "Hudson Valley College", place: "", start: "2016", end: "2020", blocks: [],
      },
    ],
    finish(w) {
      const base = newResume(w, "Backend base");
      base.id = "r-base";
      base.headline = "Backend Engineer";
      base.summary = "Backend engineer with six years building Laravel services for logistics and finance teams.";
      const skills = base.sections.at(-1)!;
      if (skills.type === "lines")
        skills.lines = [
          { id: "l1", label: "Languages", text: "PHP, TypeScript, SQL", hidden: false },
          { id: "l2", label: "Tools", text: "Laravel, Vue, React, Redis, MySQL, GitHub Actions", hidden: false },
        ];
      base.updatedAt = "2026-12-12";
      const tailored = structuredClone(base);
      tailored.id = "r-copper";
      tailored.name = "Copperfield Health, Senior Backend";
      removePick(tailored, "b-a11y");
      removePick(tailored, "b-routes");
      removePick(tailored, "b-oncall");
      tailored.sections = tailored.sections.filter((s) => s.type === "lines" || s.entries.some((e) => e.picks.length || e.roleId === "p-school"));
      tailored.updatedAt = "2026-12-18";
      w.resumes = [tailored, base];
      w.jobs = [
        {
          id: "j-copper", company: "Copperfield Health", title: "Senior Backend Engineer", url: "", deadline: "2027-01-08", status: "interested", resumeId: "r-copper",
          notes: "Dana from the meetup works on this team.", createdAt: "2026-12-16",
          posting: `Copperfield Health builds scheduling and billing tools for small clinics. We're looking for a Senior Backend Engineer to own our appointments API.

What you'll do
- Design and run Laravel services that clinics depend on every day
- Improve performance and reliability, including on-call for your services
- Mentor engineers and lead code review
- Work with product and design on accessibility for patients

What we're looking for
- 5+ years building web applications with PHP and Laravel
- Strong PostgreSQL skills and experience with Redis
- Experience with Kubernetes and AWS
- Clear documentation habits
- Experience in healthcare or HIPAA is a plus`,
          asked: ["b-quotes", "b-queue", "b-mentor", "b-portal", "b-tests", "b-routes", "b-oncall", "b-a11y"],
          suggestions: [
            { id: "g1", type: "add", blockId: "b-oncall", reason: "The post asks for on-call experience and good documentation.", state: "open" },
            { id: "g2", type: "reword", blockId: "b-mentor", text: "Mentored two junior engineers through weekly pairing and their first production launches; both were promoted within the year.", reason: "Mentoring is named as a main duty.", state: "open" },
            { id: "g3", type: "reword", blockId: "b-queue", text: "Moved 40,000 monthly invoices to Laravel queues on Kubernetes, cutting month-end runs from 3 hours to 12 minutes.", reason: "Shows reliability work at scale.", state: "open" },
          ],
          gaps: ["Kubernetes and AWS", "Healthcare or HIPAA experience"],
        },
        {
          id: "j-pinwheel", company: "Pinwheel Labs", title: "Full-Stack Developer", url: "", deadline: "", status: "applied", resumeId: "r-base", notes: "", createdAt: "2026-12-08",
          posting: "Pinwheel Labs is hiring a full-stack developer to work on our Laravel and Vue product. You'll ship features end to end, write tests, and care about accessibility.",
          asked: [], suggestions: [], gaps: [],
        },
      ];
      w.sent = [{ id: "x-pinwheel", jobId: "j-pinwheel", resumeName: "Backend base", date: "2026-12-12", doc: resolve(w, base) }];
    },
  },
  {
    id: "office",
    label: "Store lead moving into office work",
    about: "Retail experience retold for an administrative role",
    profile: {
      name: "Andre Whitlock",
      headline: "Office Administrator",
      contact: ["Astoria, NY", "andre.whitlock@example.com", "(555) 010-0177"],
    },
    roles: [
      {
        id: "p-lark", kind: "work", title: "Store Lead", org: "Lark & Linen", place: "New York, NY", start: "Aug 2021", end: "Present",
        blocks: [
          { id: "b-sched", text: "Built weekly schedules for 14 staff and covered call-outs without overtime for eight straight months.", also: "Managed weekly calendars for a team of 14, resolving last-minute gaps without overtime.", facts: "14 staff, 3 shifts a day. No overtime from January to August 2025. Used Homebase.", skills: ["scheduling", "Homebase"] },
          { id: "b-inv", text: "Reorganized stockroom records in Excel, bringing count errors from 6% down to 1.5%.", facts: "About 3,200 items. Quarterly counts. Excel with lookups and a shared log.", skills: ["Excel", "record keeping", "inventory"] },
          { id: "b-train", text: "Wrote the onboarding guide now used to train new hires in all five city stores.", facts: "22 pages. Started as notes for my store. Regional manager adopted it in 2024.", skills: ["onboarding", "training", "documentation"] },
          { id: "b-desk", text: "Handled customer questions and complaints by phone, email and in person, averaging 60 contacts a day.", facts: "60 a day on average, more in December. Zendesk for email.", skills: ["customer service", "Zendesk"] },
        ],
      },
      {
        id: "p-clinic", kind: "volunteer", title: "Front Desk Volunteer", org: "Ditmars Community Clinic", place: "Queens, NY", start: "2023", end: "Present",
        blocks: [
          { id: "b-front", text: "Check in patients, answer phones and book appointments two Saturdays a month.", facts: "4-hour shifts. Google Calendar and paper forms. About 25 patients a shift.", skills: ["front desk", "appointment scheduling", "Google Workspace"] },
        ],
      },
      { id: "p-assoc", kind: "education", title: "A.A. Business", org: "Astoria Community College", place: "", start: "2018", end: "2020", blocks: [] },
    ],
    finish(w) {
      const base = newResume(w, "Office admin");
      base.id = "r-office";
      base.summary = "Organized store lead moving into office administration, with daily experience in scheduling, records and front-desk service.";
      const skills = base.sections.at(-1)!;
      if (skills.type === "lines")
        skills.lines = [
          { id: "l1", label: "Office", text: "Excel, Google Workspace, Zendesk, Homebase", hidden: false },
          { id: "l2", label: "Languages", text: "English, conversational Spanish", hidden: false },
        ];
      base.updatedAt = "2026-12-19";
      removePick(base, "b-inv");
      w.resumes = [base];
      w.jobs = [
        {
          id: "j-north", company: "Northgate Supply", title: "Administrative Assistant", url: "", deadline: "2027-01-04", status: "interested", resumeId: "r-office", notes: "", createdAt: "2026-12-18",
          posting: `Northgate Supply is hiring an Administrative Assistant for our Long Island City office.

You will manage calendars and scheduling for a team of 20, handle data entry and records management in Excel, answer phones at the front desk, prepare invoices in QuickBooks, and help with onboarding new staff.

We're looking for strong communication, customer service experience, and comfort with Microsoft Office. Spanish is a plus.`,
          asked: ["b-sched", "b-train", "b-desk", "b-front", "b-inv"],
          suggestions: [
            { id: "g1", type: "add", blockId: "b-inv", reason: "The post asks for records management in Excel.", state: "open" },
            { id: "g2", type: "reword", blockId: "b-sched", text: "Managed weekly calendars for a team of 14 across 3 shifts a day, covering last-minute gaps without overtime.", reason: "The post calls this calendars and scheduling.", state: "open" },
            { id: "g3", type: "reword", blockId: "b-desk", text: "Answered about 60 customer questions a day by phone, email and in person, and prepared invoices in QuickBooks.", reason: "Covers the front desk and invoicing.", state: "open" },
          ],
          gaps: ["QuickBooks or invoicing"],
        },
      ];
    },
  },
  {
    id: "graduate",
    label: "Recent graduate",
    about: "Coursework, a campus job and a first full-time role",
    profile: {
      name: "Priya Lindqvist",
      headline: "Data Analyst",
      contact: ["Jersey City, NJ", "priya.lindqvist@example.com", "(555) 010-0119", "linkedin.com/in/example"],
    },
    roles: [
      {
        id: "p-library", kind: "work", title: "Student Data Assistant", org: "Meadowlark University Library", place: "Newark, NJ", start: "Sep 2024", end: "May 2026",
        blocks: [
          { id: "b-visits", text: "Built a weekly dashboard of library visits that set staffing for three branches.", also: "Turned door-counter data into a weekly Tableau dashboard that three branches use to plan staffing.", facts: "Tableau, fed from door counters. 3 branches. Replaced a spreadsheet that took a morning to update.", skills: ["Tableau", "data visualization", "reporting"] },
          { id: "b-clean", text: "Cleaned 48,000 catalog records with Python, merging duplicates that had hidden 2,300 books from search.", facts: "48,000 records. Python with pandas. 2,300 duplicates merged. Checked by two librarians.", skills: ["Python", "pandas", "data cleaning"] },
          { id: "b-desk2", text: "Helped students and faculty find sources at the research desk, eight hours a week.", facts: "8 hours a week for four semesters.", skills: ["customer service", "research"] },
        ],
      },
      {
        id: "p-transit", kind: "project", title: "Bus Delay Study", org: "Senior project", place: "", start: "2026", end: "",
        blocks: [
          { id: "b-bus", text: "Analyzed a year of bus arrival data in SQL and found two intersections behind 40% of delays on one route.", facts: "PostgreSQL. 1.1 million rows of public data. One route. 2 intersections, 40% of delay minutes. Team of 3, I did the analysis.", skills: ["SQL", "PostgreSQL", "data analysis"] },
          { id: "b-present", text: "Presented the findings to the city's transit planners, who added the route to a signal timing review.", facts: "20-minute talk in April 2026. The review is still under way.", skills: ["presentations", "communication"] },
        ],
      },
      {
        id: "p-uni", kind: "education", title: "B.S. Statistics", org: "Meadowlark University", place: "", start: "2022", end: "2026",
        blocks: [{ id: "b-tutor", text: "Tutored 12 students a semester in introductory statistics.", facts: "12 students a semester for 3 semesters. R and Excel.", skills: ["R", "Excel", "teaching"] }],
      },
    ],
    finish(w) {
      const base = newResume(w, "Tidewater, Junior Analyst");
      base.id = "r-grad";
      base.summary = "Statistics graduate who turns messy data into decisions people act on.";
      removePick(base, "b-desk2");
      removePick(base, "b-present");
      const skills = base.sections.at(-1)!;
      if (skills.type === "lines") skills.lines = [{ id: "l1", label: "Tools", text: "SQL, Python, R, Tableau, Excel", hidden: false }];
      base.updatedAt = "2026-12-20";
      w.resumes = [base];
      w.jobs = [
        {
          id: "j-tide", company: "Tidewater Insurance", title: "Junior Data Analyst", url: "", deadline: "2027-01-11", status: "interested", resumeId: "r-grad", notes: "", createdAt: "2026-12-19",
          posting: `Tidewater Insurance is looking for a Junior Data Analyst to join our claims team.

You'll write SQL every day, build dashboards in Tableau, and present what you find to people who don't work with data. You should be comfortable with Excel and Python. Experience with Snowflake or dbt is a plus.

We care about clear communication and careful data cleaning. New graduates are welcome.`,
          asked: ["b-visits", "b-clean", "b-bus", "b-tutor", "b-present", "b-desk2"],
          suggestions: [
            { id: "g1", type: "add", blockId: "b-present", reason: "The post asks for presenting to people outside data.", state: "open" },
            { id: "g2", type: "reword", blockId: "b-bus", text: "Queried 1.1 million rows of bus data in SQL and Snowflake, tracing 40% of one route's delays to two intersections.", reason: "Leads with daily SQL work.", state: "open" },
          ],
          gaps: ["Snowflake or dbt"],
        },
      ];
    },
  },
  {
    id: "designer",
    label: "Freelance designer going in-house",
    about: "Client projects pulled together into one steady story",
    profile: {
      name: "Tomasz Okoye",
      headline: "Product Designer",
      contact: ["Brooklyn, NY", "tomasz.okoye@example.com", "tomaszokoye.example.com"],
    },
    roles: [
      {
        id: "p-free", kind: "work", title: "Freelance Product Designer", org: "Self-employed", place: "Brooklyn, NY", start: "Feb 2021", end: "Present",
        blocks: [
          { id: "b-checkout", text: "Redesigned checkout for a ceramics shop, raising completed orders from 52% to 67%.", also: "Ran five interviews and two rounds of testing to redesign a shop's checkout, taking completed orders from 52% to 67%.", facts: "Fern & Kiln. 52% to 67% over 3 months. Figma. 5 customer interviews, 2 rounds of testing.", skills: ["Figma", "user research", "usability testing", "e-commerce"] },
          { id: "b-booking", text: "Designed a booking app for a chain of six barbershops, from first sketches to launch.", facts: "iOS and Android. 6 shops. Worked with 2 engineers for 5 months.", skills: ["Figma", "prototyping", "mobile"] },
          { id: "b-system", text: "Built a design system of 40 components that let two client teams ship without me.", facts: "40 components in Figma with written guidelines. Two clients still use it.", skills: ["design systems", "Figma", "documentation"] },
          { id: "b-clients", text: "Ran 23 projects for 14 clients, keeping scope, schedule and budget in one shared plan.", facts: "23 projects, 14 clients since 2021. Notion for planning.", skills: ["project management", "Notion"] },
        ],
      },
      {
        id: "p-agency", kind: "work", title: "Junior Designer", org: "Paper Lantern Studio", place: "New York, NY", start: "Jul 2018", end: "Jan 2021",
        blocks: [
          { id: "b-museum", text: "Designed the wayfinding and visitor map for a museum with 90,000 visitors a year.", facts: "Print and signs. 90,000 visitors a year. Tested with 20 visitors.", skills: ["Illustrator", "InDesign", "wayfinding"] },
        ],
      },
      { id: "p-bfa", kind: "education", title: "B.F.A. Communication Design", org: "Gowanus School of Art", place: "", start: "2014", end: "2018", blocks: [] },
    ],
    finish(w) {
      const base = newResume(w, "Product design, in-house");
      base.id = "r-design";
      base.summary = "Product designer with eight years across agency and freelance work, looking to go deep on one product.";
      removePick(base, "b-system");
      removePick(base, "b-museum");
      const skills = base.sections.at(-1)!;
      if (skills.type === "lines") skills.lines = [{ id: "l1", label: "Tools", text: "Figma, Illustrator, InDesign, Notion", hidden: false }];
      base.look.font = "serif";
      base.updatedAt = "2026-12-21";
      w.resumes = [base];
      w.jobs = [
        {
          id: "j-lantern", company: "Marigold Credit", title: "Product Designer", url: "", deadline: "", status: "interested", resumeId: "r-design", notes: "", createdAt: "2026-12-20",
          posting: `Marigold Credit helps people build a credit history. We're hiring a Product Designer to own onboarding.

You'll run user research, prototype in Figma, and grow our design systems with two engineers. You'll work closely with product management and use analytics to decide what to try next.

We're looking for strong prototyping, usability testing, and accessibility skills. Experience in fintech is a plus.`,
          asked: ["b-checkout", "b-booking", "b-clients", "b-system", "b-museum"],
          suggestions: [
            { id: "g1", type: "add", blockId: "b-system", reason: "Design systems are named as a main duty.", state: "open" },
            { id: "g2", type: "reword", blockId: "b-booking", text: "Designed a booking app for six barbershops with two engineers, lifting repeat bookings 30%.", reason: "Shows close work with engineers and a result.", state: "open" },
          ],
          gaps: ["Fintech experience", "Accessibility work"],
        },
      ];
    },
  },
];

function make(seed: Seed): Workspace {
  const w: Workspace = {
    format: "resume-bench",
    version: 1,
    profile: structuredClone(seed.profile),
    roles: seed.roles.map(({ blocks: _, ...r }) => r),
    blocks: seed.roles.flatMap((r) =>
      r.blocks.map((b): Block => ({
        id: b.id,
        roleId: r.id,
        facts: b.facts,
        skills: b.skills,
        wordings: [{ id: `${b.id}-1`, text: b.text }, ...(b.also ? [{ id: `${b.id}-2`, text: b.also }] : [])],
      })),
    ),
    resumes: [],
    jobs: [],
    sent: [],
    lastBackup: null,
  };
  seed.finish(w);
  return Workspace.parse(w);
}

export const EXAMPLES = SEEDS.map((s) => ({ id: s.id, label: s.label, about: s.about, make: () => make(s) }));
