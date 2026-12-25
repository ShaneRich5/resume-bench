# Resume Bench

Write each accomplishment once, build a resume for every job from them, and keep the exact version you sent.

Resume Bench is a static page. There is no server, account or tracking, and everything you type stays in your browser.

## What it does

- **Accomplishments.** One entry each, with the facts behind it and as many wordings as you like.
- **Resumes.** Pick, reorder and reword accomplishments. The PDF is real text, and the page count comes from the PDF itself.
- **Jobs.** Paste a post to see which of its terms are on the resume, elsewhere in your accomplishments, or nowhere.
- **Suggestions from any chatbot.** The app writes a request you paste into ChatGPT, Claude, Gemini or another chatbot, then reads the reply. It flags numbers, names and tools your own facts don't mention. Nothing changes until you accept it.
- **What you sent.** Recording an application locks that resume and its PDF.
- **Backups.** One zip of small, readable files.

## Run it

Needs Node 22 or later.

```sh
npm install
npm run dev      # work on it locally
npm test
npm run build    # writes the site to dist/
```

## Put it on GitHub Pages

1. In the repository, open Settings, then Pages, and set Source to **GitHub Actions**.
2. Push to `main`. `.github/workflows/deploy.yml` tests, builds and publishes it.

Browser storage belongs to a web address. If you plan to use a custom domain, set it up before people start saving real work.

## Keep your data in your own repository

Choose **Your data**, then **Download a backup**, and unzip it into a repository:

```
workspace.json            name, contact details, jobs and schools
blocks/                   one file per accomplishment
resumes/                  working drafts
jobs/<job>/               the post and your notes
sent/<date>-<job>/        resume.json, resume.txt and resume.pdf, exactly as sent
```

To load it back, zip the folder and choose **Restore**.

**Use a private repository.** These files hold contact details and job search history. A fork of a public repository is always public and can't be made private, so create a new private repository instead.

## Run a private copy

Copy this code into a new private repository (not a fork) and use `npm run dev` on your own computer. GitHub Pages needs a paid plan for private repositories, and on personal accounts the published site is public either way. That is safe for the app, which contains no personal data. Never commit a backup into a repository that publishes a site from it.

## Add an example

Examples live in `src/examples/index.ts`. Use made-up people and companies.

## Fonts

Source Sans 3 and Source Serif 4 are under the SIL Open Font License; the license files are in `public/fonts`.
