# Persistence Scripts Runbook

InterviewTrack persistence is event-sourced:

- Source of truth: `%APPDATA%/InterviewTrack/events.jsonl`
- Derived read model: `%APPDATA%/InterviewTrack/applications.current.json`

All write operations must go through `append_event.py`.

## Script Interfaces

- `append_event.py` - append validated event and refresh read model
- `rebuild_read_model.py` - rebuild read model from event history
- `read_listings.py` - read listings from read model (auto-rebuild if corrupt/missing)
- `search_listings.py` - query listings from read model
- `check_duplicate.py` - duplicate warning check before add

Each script accepts JSON input through stdin and returns JSON on stdout.

## Example Calls

```bash
python App/scripts/read_listings.py
python App/scripts/rebuild_read_model.py
```

Append event example:

```bash
python App/scripts/append_event.py --input "{\"event_type\":\"application_added\",\"actor_type\":\"ai_agent\",\"payload\":{\"id\":\"...\",\"job_title\":\"...\",\"listing_text\":\"...\",\"listing_url\":\"No link available\",\"evaluation_score\":6,\"recommendation\":\"APPLY\",\"status\":\"Evaluating\",\"notes\":\"AI summary\",\"created_at\":\"2026-01-01T00:00:00Z\",\"updated_at\":\"2026-01-01T00:00:00Z\"}}"
```

## Recovery

If `applications.current.json` is deleted or corrupt:

1. Run `python App/scripts/rebuild_read_model.py`
2. Re-open the app or refresh listings

`read_listings.py` also triggers rebuild automatically when the read model is invalid.

## Validation and Policy

- Event envelope is validated (`event_id`, `event_type`, `timestamp`, `actor_type`, `payload_version`, `payload`).
- `evaluation_score` must be integer `1..10`.
- Archive is blocked for `actor_type=ai_agent`.

## Test Suite

Run:

```bash
python -m unittest App/scripts/tests/test_storage_scripts.py
```

Coverage includes:

- concurrent append stress
- AI archive policy enforcement
- rebuild/recovery behavior
- duplicate detection checks
