---
name: add-application
description: Evaluate a job listing, run duplicate-check, and append through event-log storage
---

Evaluate a job listing and append a new application through the event-log storage API.

## Required Inputs

- Listing text (required)
- Listing URL (required) or explicit override `No link available`
- Optional status: `Evaluating | Applied | Interviewing | Rejected | Offer`
- Optional user notes appended after AI Summary

If URL is missing, ask once for it before persisting.

## Workflow

1. Read portfolio context from `/Portfolio` (`non-negotiables.md`, `CV.txt`, `Cover Letter.txt`, then other files).
2. Extract fields from listing with best effort (`job_title`, `company`, `compensation`, constraints).
3. Score fit `1..10` and recommendation (`APPLY` or `DO NOT APPLY`).
4. Compose `notes` with mandatory AI Summary:
   - fit rationale
   - tips/tricks
   - caveats/watch-outs
   - explicit caution when score <= 5
   - append user notes if provided
5. Run duplicate-check before append:
   - `python App/scripts/check_duplicate.py` with JSON input payload
   - include duplicate warning in output context (do not block append)
6. Persist through append-event script only (no raw file edits):
   - `python App/scripts/append_event.py` with JSON input
   - event type: `application_added`
   - actor type: `ai_agent`
   - payload must include schema fields (`id`, title/listing data, score/recommendation, status, notes, created/updated timestamps)

## Constraints

- Do not archive/delete records from this skill.
- Always write through script interfaces.
- Keep output concise with position/company/url/score/recommendation/status/id.
