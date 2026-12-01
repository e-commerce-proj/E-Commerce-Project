// Builds the "Moodle Submission" folder from the latest project files.
// Run from the project folder:   node tools/build-submission.js
// Re-run it after changing README.md (e.g. adding student names) so the copies match.
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "Moodle Submission");
const REPO = "https://github.com/e-commerce-proj/E-Commerce-Project";
const SITE = "https://e-commerce-proj.github.io/E-Commerce-Project/";
// Browsers used to print PDFs (headless). Chrome first, Edge as a fallback.
const BROWSERS = ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
                  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"].filter(b => fs.existsSync(b));

// Made outside this script (exported from the slide deck / generated in Word format), never deleted
const keep = new Set(["00-Submission-Document.docx", "08-Presentation.pptx", "08-Presentation.pdf"]);
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (!keep.has(f)) fs.rmSync(path.join(OUT, f), { recursive: true, force: true });

const copy = (from, to) => fs.copyFileSync(path.join(ROOT, from), path.join(OUT, to));

// 1 + 2: links
fs.writeFileSync(path.join(OUT, "01-GitHub-Repository-URL.txt"), REPO + "\r\n");
fs.writeFileSync(path.join(OUT, "02-GitHub-Pages-URL.txt"), SITE + "\r\n");

// 3: SQL
copy("database/database.sql", "03-database.sql");
fs.mkdirSync(path.join(OUT, "03-extra-sql"));
copy("database/sample-orders.sql", "03-extra-sql/sample-orders.sql");
copy("database/analytics.sql", "03-extra-sql/analytics.sql");

// 4: ERD
copy("docs/erd.png", "04-ERD.png");
copy("screenshots/18-erd-supabase-schema-visualizer.jpg", "04-ERD-Supabase-Schema-Visualizer.jpg");

// 5: screenshots (zip)
execFileSync("powershell.exe", ["-NoProfile", "-Command",
  `Compress-Archive -Path '${path.join(ROOT, "screenshots", "*")}' -DestinationPath '${path.join(OUT, "05-Screenshots.zip")}' -Force`]);

// Markdown -> PDF (GitHub renders the Markdown, Edge prints it)
async function mdToPdf(mdFile, pdfName, title) {
  const md = fs.readFileSync(path.join(ROOT, mdFile), "utf8");
  const res = await fetch("https://api.github.com/markdown", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "text/html", "User-Agent": "build-submission-script" },
    body: JSON.stringify({ text: md, mode: "gfm", context: "e-commerce-proj/E-Commerce-Project" })
  });
  if (!res.ok) throw new Error(`GitHub markdown API ${res.status} for ${mdFile}`);
  const body = await res.text();
  const base = "file:///" + path.join(ROOT, path.dirname(mdFile)).replace(/\\/g, "/") + "/";
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><base href="${base}">
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: "Segoe UI", Arial, sans-serif; font-size: 10.5pt; line-height: 1.5; color: #1d2433; }
  h1 { font-size: 20pt; border-bottom: 2px solid #1f5f4f; padding-bottom: 4px; }
  h2 { font-size: 14pt; color: #1f5f4f; margin-top: 18px; border-bottom: 1px solid #e2dbcd; padding-bottom: 2px; }
  h3 { font-size: 12pt; }
  table { border-collapse: collapse; width: 100%; margin: 8px 0; page-break-inside: auto; }
  th, td { border: 1px solid #d6cfc1; padding: 4px 7px; text-align: left; vertical-align: top; }
  th { background: #f1ece2; }
  tr { page-break-inside: avoid; }
  code { font-family: Consolas, "Courier New", monospace; font-size: 9pt; background: #f3f0ea; padding: 1px 3px; border-radius: 3px; }
  pre { background: #f3f0ea; padding: 8px 10px; border-radius: 6px; white-space: pre-wrap; page-break-inside: avoid; }
  pre code { background: none; padding: 0; }
  img { max-width: 100%; }
  a { color: #1f5f4f; }
  .anchor, .octicon { display: none; }
</style></head><body>${body}</body></html>`;
  const tmpHtml = path.join(os.tmpdir(), `submission-${pdfName}.html`);
  fs.writeFileSync(tmpHtml, html);
  // A headless browser sometimes hangs: give each try 60 s, and fall back to the next browser.
  const tries = [...BROWSERS, ...BROWSERS];
  for (let attempt = 1; attempt <= tries.length; attempt++) {
    const browser = tries[attempt - 1];
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "edge-pdf-"));
    try {
      execFileSync(browser, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-pdf-header-footer", `--user-data-dir=${profile}`,
        `--print-to-pdf=${path.join(OUT, pdfName)}`, "file:///" + tmpHtml.replace(/\\/g, "/")], { stdio: "ignore", timeout: 60000 });
      break;
    } catch (e) {
      if (attempt === tries.length) throw new Error(`Could not print ${pdfName}: ${e.message}`);
    } finally {
      try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
    }
  }
  fs.rmSync(tmpHtml, { force: true });
}

(async () => {
  // 6: README
  copy("README.md", "06-README.md");
  await mdToPdf("README.md", "06-README.pdf", "CampusShelf – README");
  // 7: security review
  await mdToPdf("docs/security-review.md", "07-Security-Review.pdf", "CampusShelf – Security Review");
  // extras that support the marks for reflection and explanation
  await mdToPdf("docs/reflection.md", "09-Reflection.pdf", "CampusShelf – Reflection and Interpretation");
  await mdToPdf("docs/presentation-notes.md", "10-Presentation-Notes.pdf", "CampusShelf – Presentation Notes");

  fs.writeFileSync(path.join(OUT, "00-READ-ME-FIRST.txt"), [
    "INT424 Final Project – CampusShelf (Project 1: University Bookstore)",
    "",
    "00  Everything in one Word file  00-Submission-Document.docx (all 8 items + reflection + full SQL)",
    "",
    "01  GitHub repository URL        01-GitHub-Repository-URL.txt",
    "02  GitHub Pages URL             02-GitHub-Pages-URL.txt",
    "03  Database SQL file            03-database.sql   (extras: 03-extra-sql/)",
    "04  ERD                          04-ERD.png        (also 04-ERD-Supabase-Schema-Visualizer.jpg)",
    "05  Screenshots                  05-Screenshots.zip (24 images)",
    "06  README.md                    06-README.md and 06-README.pdf",
    "07  Security review              07-Security-Review.pdf",
    "08  Final presentation           08-Presentation.pptx and 08-Presentation.pdf",
    "    Extra: reflection            09-Reflection.pdf",
    "    Extra: presentation notes    10-Presentation-Notes.pdf",
    "",
    "Live site: " + SITE,
    "Code:      " + REPO,
    ""
  ].join("\r\n"));

  const missing = [...keep].filter(f => !fs.existsSync(path.join(OUT, f)));
  console.log("Built:", OUT);
  for (const f of fs.readdirSync(OUT)) console.log("  " + f);
  if (missing.length) console.log("Not there yet (export from the slide deck):", missing.join(", "));
})().catch(e => { console.error(e.message); process.exit(1); });
