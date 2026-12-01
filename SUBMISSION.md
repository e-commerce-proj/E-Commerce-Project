# Moodle Submission Checklist – INT424 Final Project

Everything the brief asks for (section 5), where it is, and what to upload.

| No. | Required submission | Submit this |
|---|---|---|
| 1 | GitHub Repository URL | https://github.com/malikmufid/E-Commerce-Project |
| 2 | GitHub Pages URL | https://malikmufid.github.io/E-Commerce-Project/ |
| 3 | Database SQL file | [`database/database.sql`](database/database.sql) (tables, data, RLS, triggers, views, storage). Optional extras: `database/sample-orders.sql`, `database/analytics.sql` |
| 4 | ERD | [`docs/erd.png`](docs/erd.png) (Supabase view: `screenshots/18-erd-supabase-schema-visualizer.jpg`) |
| 5 | Screenshots | The [`screenshots/`](screenshots/) folder (24 images; index in README → *Screenshots*) |
| 6 | README.md | [`README.md`](README.md): **add student names and IDs first** |
| 7 | Security review | [`docs/security-review.md`](docs/security-review.md) |
| 8 | Final presentation | The slide deck (download as PowerPoint or PDF from its Share menu) + [`docs/presentation-notes.md`](docs/presentation-notes.md) |

Also useful for *Reflection and interpretation* (10%): [`docs/reflection.md`](docs/reflection.md).

## Before you submit

- [ ] Student names and IDs added to `README.md`, `about.html` and the presentation cover slide.
- [ ] Changes committed and pushed; the live site checked after the push (Ctrl+F5).
- [ ] The repository is **Public** and the Pages site opens in a private/incognito window.
- [ ] No passwords, service_role key or real customer data in the repository.
- [ ] Every group member can explain the code (see `docs/presentation-notes.md`).

## README requirements (section 5)

| Required | Where in README.md |
|---|---|
| Project title | First line |
| Student names and IDs | Table at the top (**to fill in**) |
| Project description | Paragraph under the title |
| Main application features | *Main features* |
| Technologies used | *Technologies* |
| Database structure | *Database structure* (ERD + keys table) |
| Instructions for running the project | *How to run the project* |
| GitHub repository URL | Table at the top |
| GitHub Pages URL | Table at the top |

## Building the upload folder

Run `node tools/build-submission.js` in the project folder. It creates **`Moodle Submission/`** with every file above, numbered 01–10, and PDFs of the README, security review, reflection and presentation notes. Re-run it after any change, for example after adding the student names. The presentation files (`08-Presentation.pptx` / `.pdf`) are exported from the slide deck (Share → Export) and are kept when the folder is rebuilt.
