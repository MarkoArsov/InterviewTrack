from __future__ import annotations

from typing import Any, Dict

from storage_common import (
    EVENT_TYPE_APPLICATION_ADDED,
    EVENT_TYPE_APPLICATION_ARCHIVED,
    EVENT_TYPE_APPLICATION_UPDATED,
    FileLock,
    StorageError,
    append_jsonl_line,
    apply_event,
    build_event_from_input,
    derive_recommendation,
    emit_success,
    ensure_storage_files,
    get_storage_paths,
    parse_input_json,
    read_events,
    rebuild_model,
    run_with_error_handling,
    sort_applications,
    utc_now_iso,
    validate_added_payload,
)


def _normalize_add_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    normalized = dict(payload)
    score = normalized.get("evaluation_score")
    if isinstance(score, int) and "recommendation" not in normalized:
        normalized["recommendation"] = derive_recommendation(score)

    if (
        not isinstance(normalized.get("listing_url"), str)
        or not str(normalized.get("listing_url", "")).strip()
    ):
        normalized["listing_url"] = "No link available"

    if "notes" not in normalized:
        normalized["notes"] = ""
    if "created_at" not in normalized:
        normalized["created_at"] = utc_now_iso()
    if "updated_at" not in normalized:
        normalized["updated_at"] = normalized["created_at"]

    return validate_added_payload(normalized)


def _normalize_update_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    application_id = payload.get("id")
    if not isinstance(application_id, str) or not application_id.strip():
        raise StorageError("ERR_INVALID_INPUT", "Update payload requires id.")

    updates = payload.get("updates")
    if not isinstance(updates, dict) or not updates:
        raise StorageError(
            "ERR_INVALID_INPUT", "Update payload requires non-empty updates object."
        )

    normalized_updates = dict(updates)
    score = normalized_updates.get("evaluation_score")
    if isinstance(score, int) and "recommendation" not in normalized_updates:
        normalized_updates["recommendation"] = derive_recommendation(score)
    if "updated_at" not in normalized_updates:
        normalized_updates["updated_at"] = utc_now_iso()

    return {
        "id": application_id.strip(),
        "updates": normalized_updates,
    }


def _normalize_archive_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    application_id = payload.get("id")
    if not isinstance(application_id, str) or not application_id.strip():
        raise StorageError("ERR_INVALID_INPUT", "Archive payload requires id.")
    archived_at = payload.get("archived_at")
    if not isinstance(archived_at, str) or not archived_at.strip():
        archived_at = utc_now_iso()

    return {
        "id": application_id.strip(),
        "archived_at": archived_at,
    }


def main() -> None:
    input_payload = parse_input_json()
    event_type = input_payload.get("event_type")
    payload = input_payload.get("payload")

    if not isinstance(event_type, str):
        raise StorageError("ERR_INVALID_INPUT", "event_type is required.")
    if not isinstance(payload, dict):
        raise StorageError("ERR_INVALID_INPUT", "payload is required.")

    normalized_input = dict(input_payload)
    if event_type == EVENT_TYPE_APPLICATION_ADDED:
        normalized_input["payload"] = _normalize_add_payload(payload)
    elif event_type == EVENT_TYPE_APPLICATION_UPDATED:
        normalized_input["payload"] = _normalize_update_payload(payload)
    elif event_type == EVENT_TYPE_APPLICATION_ARCHIVED:
        normalized_input["payload"] = _normalize_archive_payload(payload)

    event = build_event_from_input(normalized_input)

    paths = get_storage_paths()
    ensure_storage_files(paths)

    with FileLock(paths.lock_path):
        events, warnings = read_events(paths)
        model = rebuild_model(events)

        if event["event_type"] == EVENT_TYPE_APPLICATION_ADDED:
            application_id = event["payload"]["id"]
            if application_id in model:
                raise StorageError(
                    "ERR_CONFLICT", f"Application id already exists: {application_id}"
                )
        else:
            application_id = event["payload"]["id"]
            if application_id not in model:
                raise StorageError(
                    "ERR_NOT_FOUND", f"Application id not found: {application_id}"
                )

        persisted_application = apply_event(model, event, strict=True)
        append_jsonl_line(paths.events_path, event)

        write_warning = None
        try:
            from storage_common import atomic_write_json

            atomic_write_json(
                paths.read_model_path,
                {
                    "version": 1,
                    "generated_at": utc_now_iso(),
                    "warnings": warnings,
                    "applications": sort_applications(model.values()),
                },
            )
        except Exception:
            write_warning = "read_model_write_failed_rebuild_required"

    result: Dict[str, Any] = {
        "ok": True,
        "event_id": event["event_id"],
        "event_type": event["event_type"],
        "persisted_at": event["timestamp"],
        "application": persisted_application,
    }
    if write_warning is not None:
        result["warning"] = write_warning

    emit_success(result)


if __name__ == "__main__":
    run_with_error_handling(main)
