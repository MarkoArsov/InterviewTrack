---
name: windows-installer
description: Build the Windows installer with preflight checks and return the artifact path
---

Build a fresh Windows installer for InterviewTrack and return the artifact path.

## Workflow

1. Preflight checks in `App/`:
   - verify `package.json` exists
   - verify Node/npm are available
2. Install dependencies:
   - `npm install`
3. Build installer:
   - `npm run build`
4. Determine app version from `App/package.json`.
5. Locate installer artifact:
   - `App/release/<version>/InterviewTrack-Windows-<version>-Setup.exe`
6. Return concise result:
   - success/failure
   - artifact path when successful
   - short diagnostics when failed

## Constraints

- Keep behavior non-destructive (no force git operations).
- Do not modify unrelated project files.
