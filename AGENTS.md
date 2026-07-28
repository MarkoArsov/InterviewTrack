# InterviewTrack - Job Application Tracking App

## Overview
Local Electron app for evaluating job listings and tracking applications through the hiring pipeline.

## Tech Stack
- Frontend: React + Vite + Tailwind CSS
- Desktop: Electron (electron-vite)
- Storage: Local JSON file
- Search: Fuse.js (client-side fuzzy search)

## Project Structure
- `/App` - Electron application source
- `/App/electron` - Electron main + preload processes
- `/App/src` - React renderer
- `/App/data` - JSON data storage
- `/Portfolio` - CV, cover letter, and preferences
- `/App/scripts` - Storage scripts and persistence tests
- `/.opencode/skills` - Repo-local OpenCode skills
- `/.agents/skills` - Agent-compatible skill mirror
- `/.claude/skills` - Claude Code project skill mirror

## Available Skills

### add-application
Evaluate a job listing and append it through the event-log storage API.

Important behavior for this skill:
- Always populate `notes` with an AI Summary (especially when score is `<= 5`), including tips/tricks and important listing caveats.
- If user provides notes, append them after the AI Summary.
- Listing URL must be collected before save; if missing, ask for it once. User may explicitly override with `No link available`.
- Run duplicate-check before append and return warning context.
- Persist via `App/scripts/append_event.py` only (no raw file edits).

Usage:
```
[Skill] add-application
[paste job listing text]
[Listing URL, or provide explicit override when prompted]
[optional: Status: Evaluating | Applied | Interviewing | Rejected | Offer]
[optional: Additional Notes to append to AI Summary]
```

### windows-installer
Build a new Windows installer (.exe) for the current code.

Usage:
```
[Skill] windows-installer
```

Output: installer path and next steps

## Slash Command Aliases

- `/add-application` -> provided directly by skill `add-application`
- `/build-windows-installer` -> deprecated pointer to skill `windows-installer`

## Running the App
```bash
cd App
npm install
npm run dev
```

## Packaging (Windows)
Build an installer:
```bash
cd App
npm install
npm run build
```

The NSIS installer creates Start Menu and Desktop shortcuts.
To update, build a new installer and run it; shortcuts continue to work (no need to recreate them).

## Data Location
Applications stored in the OS user data folder (shared for dev + packaged):
- Windows: `%APPDATA%/InterviewTrack/applications.current.json`

Event-log storage files:
- `%APPDATA%/InterviewTrack/events.jsonl`
- `%APPDATA%/InterviewTrack/applications.current.json`

## Conventions
- Use functional React components with hooks
- Tailwind for all styling (no CSS modules)
- 2-space indentation in JSON files
- ISO 8601 timestamps
