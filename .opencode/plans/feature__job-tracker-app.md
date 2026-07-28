# 1. Goal

Harden local persistence so listings are not lost from accidental overwrite or concurrent AI writes, while keeping setup minimal and agent-friendly. Replace the custom `/add-application` and `/build-windows-installer` commands with repo-local skills that enforce consistent, safe workflows.

# 2. Acceptance Criteria

- Concurrent writes from multiple AI sessions/processes do not lose records or corrupt persisted data.
- AI-facing workflows can add/read/search listings but cannot delete/archive them.
- Human users can archive listings (soft delete) from UI; archived records remain recoverable.
- App behavior remains functionally equivalent for core listing views and updates.
- Duplicate detection runs before add and returns warning context.
- New add skill always produces evaluation score + recommendation + detailed AI summary in notes.
- New windows-installer skill performs preflight, builds installer, and returns artifact path.
- Read model can be rebuilt from event history if derived file is missing/corrupt.

# 3. Scope (In / Out)

## In

- Append-only event-log persistence model plus materialized read model.
- Shared script-based storage operations (append, rebuild, read, search, duplicate-check).
- Concurrency-safe write path with lock and atomic file operations.
- Policy enforcement: AI cannot archive/delete; human UI can archive only.
- Repo-local skill to replace `/add-application`.
- Repo-local skill to replace `/build-windows-installer`.
- Fresh-start initialization (no legacy migration).

## Out

- Migration/import of historical data from old files.
- Tamper-proof cryptographic enforcement against arbitrary manual file edits.
- External DB infrastructure (SQLite/Postgres/cloud service).

# 4. Key Decisions

- `D1`: Source of truth is append-only `events.jsonl` (one event per line).
- `D2`: Keep a derived `applications.current.json` read model for fast UI reads.
- `D3`: All writes go through a shared script API with file locking + atomic append/write.
- `D4`: Physical deletion is disallowed; use archive event only.
- `D5`: Archive event is accepted only when `actor_type=human_ui`.
- `D6`: AI skill surface only includes add/read/search/duplicate-check operations.
- `D7`: Replace command-based flows with repo-local skills that call scripts (not raw file edits).

# 5. Implementation Contract (if relevant)

## Inputs/outputs

- Add operation input:
  - listing text (required)
  - listing URL or explicit override (required)
  - optional status
  - optional user notes
  - `actor_type` (`ai_agent` for skill)
- Add operation output:
  - created record id
  - score/recommendation
  - duplicate warning metadata (if applicable)
  - persisted timestamp
- Search/read operation input:
  - query string, optional filters/status, optional recency window
- Search/read output:
  - matching records from current read model

## API/interfaces

- Python script interfaces (repo-local, called by skill/Electron main):
  - `append_event.py`
  - `rebuild_read_model.py`
  - `read_listings.py`
  - `search_listings.py`
  - `check_duplicate.py`
- Electron main delegates persistence IPC handlers to script-backed operations.

## Validation rules

- Event envelope must include: `event_id`, `event_type`, `timestamp`, `actor_type`, `payload_version`, `payload`.
- `application_added` requires: `id`, `job_title`, `listing_text`, `listing_url`, `evaluation_score`, `recommendation`, `status`, `notes`, `created_at`, `updated_at`.
- `evaluation_score` is integer `1..10`.
- `status` must be one of app-supported statuses.
- `application_archived` is rejected for `actor_type=ai_agent`.

## Schema/migrations

- No legacy migration.
- Fresh-start files created if absent:
  - `%APPDATA%/InterviewTrack/events.jsonl`
  - `%APPDATA%/InterviewTrack/applications.current.json`

# 6. Implementation Steps

1. Define event schema and status policy matrix (AI vs human allowed events).
2. Implement append script with cross-process lock, append+fsync, and structured error codes.
3. Implement replay/rebuild script to produce `applications.current.json` atomically.
4. Implement read/search/duplicate-check scripts against read model.
5. Integrate Electron main IPC handlers to script operations (remove direct full-file rewrite path).
6. Update renderer interactions to preserve current UX behavior with archived filtering semantics.
7. Create repo-local add skill replacing `/add-application`:
   - required URL check
   - duplicate check first
   - scoring + recommendation
   - detailed AI summary in notes
   - append through script API only
8. Create repo-local installer skill replacing `/build-windows-installer`:
   - preflight checks
   - run build
   - locate installer artifact
   - return concise result with path and failure diagnostics
9. Deprecate/remove old custom command docs and point to skills.
10. Add tests and runbook docs for concurrency, recovery, and skill usage.

# 7. Risks / Edge Cases

- Partial trailing JSONL line after crash/interruption.
- Lock contention/timeouts under high parallel agent activity.
- Read-model drift if rebuild is skipped after write failure.
- Duplicate detection false positives/false negatives.
- Agents bypassing skills and editing files directly (not fully prevented by chosen boundary).
- Windows environment differences affecting installer build prerequisites.

# 8. Validation / Testing Strategy

- Concurrency stress test with multiple parallel add operations; verify no lost ids/corrupt lines.
- Policy test: AI archive attempt fails deterministically; human archive succeeds.
- Recovery test: delete/corrupt read model then rebuild from events and verify parity.
- Duplicate test: near-identical company/title within window triggers warning.
- End-to-end add skill test validates required URL behavior and notes content shape.
- End-to-end installer skill test validates preflight failures and success artifact reporting.

# 9. DoD Checklist

- [ ] Event schema documented and validated in scripts.
- [ ] Append-only persistence operational with lock + atomic writes.
- [ ] Human-only archive policy enforced in write path.
- [ ] Add/read/search/duplicate scripts implemented and wired.
- [ ] Electron IPC persistence path switched to script-backed operations.
- [ ] Repo-local add skill created and documented.
- [ ] Repo-local windows-installer skill created and documented.
- [ ] Legacy command references updated/deprecated.
- [ ] Automated/manual validation scenarios pass.
- [ ] Recovery/runbook documentation added.
