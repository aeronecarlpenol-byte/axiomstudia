# Axiom Studia

Axiom Studia is my personal study workspace. I built it for my own use to bring the everyday parts of studying into one place: academic subjects and grades, tasks, study sessions, learning resources, and personal notes.

The goal is simple: make it easier to plan what to study, stay focused, and keep school materials organized by subject. The interface uses a black background with monochrome surfaces and ice-blue accents, and the workspace adapts to desktop and mobile screens.

## What it can do

- Organize subjects by academic year and term.
- Track grades and calculate a unit-weighted GWA using the configured grading system.
- Review academic analytics by term and academic year.
- Add, edit, complete, and schedule study tasks.
- Use the workspace study timer and review recorded study sessions.
- Keep editable notes for each subject and import outlines with headings and nested lists.
- Store links and other learning resources with the related subject.
- Keep local recovery data and optionally synchronize a workspace with Supabase.

## Run it locally

The project is a browser-based app with no frontend build step. Python 3 is used to serve the files locally.

1. Install Python 3 if it is not already available.
2. From the project folder, run `start.bat`, or start the server manually:

   ```powershell
   python serve.py
   ```

3. Open [http://localhost:3000](http://localhost:3000).

Some cloud features require a Supabase project. Follow [CLOUD_SETUP.md](CLOUD_SETUP.md) to configure it. The cloud service is optional for running the local app.

## Run the automated checks

Install the test dependencies and run the project checks:

```powershell
pnpm install
pnpm test
```

The test scripts cover selected grading, calendar, storage, task, and timer behavior. They do not replace checking the app in a browser or verifying a deployed Supabase project.

## Project layout

- `index.html` — application entry point
- `css/` — application theme and component styles
- `js/` — application logic and views
- `supabase/migrations/` — cloud database setup and updates
- `tests/` — automated checks
- `CLOUD_SETUP.md` — Supabase configuration and recovery guide

## Cloud setup and data

The app can use a Supabase backend for account-scoped synchronization. Cloud configuration uses a public publishable key; private credentials must stay out of frontend files. Browser-local recovery data is retained to help protect against connection interruptions. PDF files remain stored on the device.

Read [CLOUD_SETUP.md](CLOUD_SETUP.md) before configuring or deploying the cloud backend. It explains the database setup, access rules, sync behavior, and recovery limits.

## About the project

Axiom Studia is an ongoing student project. I continue to improve it based on the study workflow I need, with the aim of keeping the features useful, understandable, and connected to the right subject.
