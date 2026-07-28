from __future__ import annotations

import json
import os
import tempfile
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Dict, Iterable, List, Tuple

READ_MODEL_VERSION = 1
PAYLOAD_VERSION = 1

EVENT_TYPE_APPLICATION_ADDED = "application_added"
EVENT_TYPE_APPLICATION_UPDATED = "application_updated"
EVENT_TYPE_APPLICATION_ARCHIVED = "application_archived"

EVENT_TYPES = {
    EVENT_TYPE_APPLICATION_ADDED,
    EVENT_TYPE_APPLICATION_UPDATED,
    EVENT_TYPE_APPLICATION_ARCHIVED,
}

ACTOR_TYPE_AI_AGENT = "ai_agent"
ACTOR_TYPE_HUMAN_UI = "human_ui"
ACTOR_TYPES = {ACTOR_TYPE_AI_AGENT, ACTOR_TYPE_HUMAN_UI}

VALID_STATUSES = {
    "Evaluating",
    "Applied",
    "Interviewing",
    "Rejected",
    "Offer",
    "Withdrawn",
}

VALID_RECOMMENDATIONS = {"APPLY", "DO NOT APPLY"}

EVENTS_FILENAME = "events.jsonl"
READ_MODEL_FILENAME = "applications.current.json"
LOCK_FILENAME = ".storage.lock"


class StorageError(Exception):
    def __init__(
        self, error_code: str, message: str, details: Dict[str, Any] | None = None
    ):
        super().__init__(message)
        self.error_code = error_code
        self.message = message
        self.details = details or {}


@dataclass(frozen=True)
class StoragePaths:
    base_dir: Path
    events_path: Path
    read_model_path: Path
    lock_path: Path


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def parse_iso8601(value: str) -> datetime:
    normalized = value.strip()
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(normalized)
    except ValueError as error:
        raise StorageError(
            "ERR_INVALID_INPUT", f"Invalid ISO timestamp: {value}"
        ) from error
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def get_storage_paths() -> StoragePaths:
    configured = os.environ.get("INTERVIEWTRACK_DATA_DIR", "").strip()
    if configured:
        base_dir = Path(configured)
    else:
        appdata = os.environ.get("APPDATA", "").strip()
        if appdata:
            base_dir = Path(appdata) / "InterviewTrack"
        else:
            base_dir = Path.home() / ".interviewtrack"

    return StoragePaths(
        base_dir=base_dir,
        events_path=base_dir / EVENTS_FILENAME,
        read_model_path=base_dir / READ_MODEL_FILENAME,
        lock_path=base_dir / LOCK_FILENAME,
    )


def ensure_storage_files(paths: StoragePaths) -> None:
    paths.base_dir.mkdir(parents=True, exist_ok=True)
    if not paths.events_path.exists():
        paths.events_path.touch()


def empty_read_model(warnings: List[str] | None = None) -> Dict[str, Any]:
    return {
        "version": READ_MODEL_VERSION,
        "generated_at": utc_now_iso(),
        "warnings": warnings or [],
        "applications": [],
    }


def atomic_write_json(path: Path, payload: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_path = tempfile.mkstemp(
        prefix=f"{path.name}.", suffix=".tmp", dir=str(path.parent)
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as temp_file:
            json.dump(payload, temp_file, indent=2)
            temp_file.write("\n")
            temp_file.flush()
            os.fsync(temp_file.fileno())
        os.replace(temp_path, path)
    finally:
        if os.path.exists(temp_path):
            os.unlink(temp_path)


def append_jsonl_line(path: Path, payload: Dict[str, Any]) -> None:
    line = json.dumps(payload, separators=(",", ":"), ensure_ascii=True)
    with path.open("a", encoding="utf-8", newline="\n") as events_file:
        events_file.write(line)
        events_file.write("\n")
        events_file.flush()
        os.fsync(events_file.fileno())


class FileLock:
    def __init__(
        self, lock_path: Path, timeout_seconds: float = 15.0, poll_seconds: float = 0.05
    ):
        self.lock_path = lock_path
        self.timeout_seconds = timeout_seconds
        self.poll_seconds = poll_seconds
        self._acquired = False

    def __enter__(self) -> "FileLock":
        deadline = time.monotonic() + self.timeout_seconds
        while True:
            try:
                fd = os.open(str(self.lock_path), os.O_CREAT | os.O_EXCL | os.O_WRONLY)
                with os.fdopen(fd, "w", encoding="utf-8") as lock_file:
                    lock_file.write(f"pid={os.getpid()} acquired_at={utc_now_iso()}\n")
                self._acquired = True
                return self
            except FileExistsError:
                if time.monotonic() >= deadline:
                    raise StorageError(
                        "ERR_LOCK_TIMEOUT",
                        "Timed out waiting for storage write lock.",
                        {"lock_path": str(self.lock_path)},
                    )
                time.sleep(self.poll_seconds)

    def __exit__(self, exc_type, exc, traceback) -> None:  # type: ignore[override]
        if self._acquired:
            try:
                self.lock_path.unlink(missing_ok=True)
            except OSError:
                pass


def _required_string(payload: Dict[str, Any], field: str) -> str:
    value = payload.get(field)
    if not isinstance(value, str) or not value.strip():
        raise StorageError("ERR_INVALID_INPUT", f"{field} must be a non-empty string.")
    return value.strip()


def _optional_string(payload: Dict[str, Any], field: str) -> str | None:
    value = payload.get(field)
    if value is None:
        return None
    if not isinstance(value, str):
        raise StorageError(
            "ERR_INVALID_INPUT", f"{field} must be a string when provided."
        )
    trimmed = value.strip()
    return trimmed or None


def _normalize_score(value: Any) -> int:
    if not isinstance(value, int):
        raise StorageError(
            "ERR_INVALID_INPUT", "evaluation_score must be an integer between 1 and 10."
        )
    if value < 1 or value > 10:
        raise StorageError(
            "ERR_INVALID_INPUT", "evaluation_score must be an integer between 1 and 10."
        )
    return value


def _normalize_status(value: Any) -> str:
    if not isinstance(value, str):
        raise StorageError("ERR_INVALID_INPUT", "status must be a string.")
    status = value.strip()
    if status not in VALID_STATUSES:
        raise StorageError("ERR_INVALID_INPUT", f"Invalid status: {status}")
    return status


def _normalize_recommendation(value: Any) -> str:
    if not isinstance(value, str):
        raise StorageError("ERR_INVALID_INPUT", "recommendation must be a string.")
    recommendation = value.strip().upper()
    if recommendation not in VALID_RECOMMENDATIONS:
        raise StorageError("ERR_INVALID_INPUT", f"Invalid recommendation: {value}")
    return recommendation


def derive_recommendation(score: int) -> str:
    return "APPLY" if score >= 6 else "DO NOT APPLY"


def validate_event_envelope(event: Dict[str, Any]) -> Dict[str, Any]:
    event_id = _required_string(event, "event_id")
    event_type = _required_string(event, "event_type")
    timestamp = _required_string(event, "timestamp")
    actor_type = _required_string(event, "actor_type")
    payload_version = event.get("payload_version")
    payload = event.get("payload")

    if event_type not in EVENT_TYPES:
        raise StorageError("ERR_INVALID_INPUT", f"Unsupported event_type: {event_type}")
    if actor_type not in ACTOR_TYPES:
        raise StorageError("ERR_INVALID_INPUT", f"Unsupported actor_type: {actor_type}")
    if payload_version != PAYLOAD_VERSION:
        raise StorageError("ERR_INVALID_INPUT", "Unsupported payload_version.")
    if not isinstance(payload, dict):
        raise StorageError("ERR_INVALID_INPUT", "payload must be an object.")

    parse_iso8601(timestamp)

    normalized: Dict[str, Any] = {
        "event_id": event_id,
        "event_type": event_type,
        "timestamp": timestamp,
        "actor_type": actor_type,
        "payload_version": payload_version,
    }

    if event_type == EVENT_TYPE_APPLICATION_ADDED:
        normalized["payload"] = validate_added_payload(payload)
    elif event_type == EVENT_TYPE_APPLICATION_UPDATED:
        normalized["payload"] = validate_updated_payload(payload)
    elif event_type == EVENT_TYPE_APPLICATION_ARCHIVED:
        normalized["payload"] = validate_archived_payload(payload)
    return normalized


def validate_added_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    app_id = _required_string(payload, "id")
    job_title = _required_string(payload, "job_title")
    listing_text = _required_string(payload, "listing_text")
    listing_url = _required_string(payload, "listing_url")
    score = _normalize_score(payload.get("evaluation_score"))
    recommendation = _normalize_recommendation(payload.get("recommendation"))
    status = _normalize_status(payload.get("status"))

    notes = payload.get("notes", "")
    if not isinstance(notes, str):
        raise StorageError("ERR_INVALID_INPUT", "notes must be a string.")

    created_at = _required_string(payload, "created_at")
    updated_at = _required_string(payload, "updated_at")
    parse_iso8601(created_at)
    parse_iso8601(updated_at)

    normalized: Dict[str, Any] = {
        "id": app_id,
        "job_title": job_title,
        "company": _optional_string(payload, "company"),
        "listing_text": listing_text,
        "listing_url": listing_url,
        "compensation": _optional_string(payload, "compensation"),
        "evaluation_score": score,
        "recommendation": recommendation,
        "status": status,
        "notes": notes.strip(),
        "created_at": created_at,
        "updated_at": updated_at,
    }

    evaluation_notes = _optional_string(payload, "evaluation_notes")
    if evaluation_notes is not None:
        normalized["evaluation_notes"] = evaluation_notes

    archived_at = _optional_string(payload, "archived_at")
    if archived_at is not None:
        parse_iso8601(archived_at)
        normalized["archived_at"] = archived_at

    return normalized


def validate_updated_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    app_id = _required_string(payload, "id")
    updates = payload.get("updates")
    if not isinstance(updates, dict) or not updates:
        raise StorageError("ERR_INVALID_INPUT", "updates must be a non-empty object.")

    allowed_fields = {
        "job_title",
        "company",
        "listing_text",
        "listing_url",
        "compensation",
        "evaluation_score",
        "recommendation",
        "status",
        "notes",
        "evaluation_notes",
        "updated_at",
        "archived_at",
    }

    normalized_updates: Dict[str, Any] = {}
    for key, value in updates.items():
        if key not in allowed_fields:
            raise StorageError("ERR_INVALID_INPUT", f"Unsupported update field: {key}")

        if key in {"job_title", "listing_text", "listing_url"}:
            if not isinstance(value, str) or not value.strip():
                raise StorageError(
                    "ERR_INVALID_INPUT", f"{key} must be a non-empty string."
                )
            normalized_updates[key] = value.strip()
            continue

        if key in {
            "company",
            "compensation",
            "notes",
            "evaluation_notes",
            "archived_at",
        }:
            if value is None:
                normalized_updates[key] = None
            elif isinstance(value, str):
                trimmed = value.strip()
                normalized_updates[key] = trimmed if trimmed else None
            else:
                raise StorageError(
                    "ERR_INVALID_INPUT", f"{key} must be a string or null."
                )
            if key == "archived_at" and normalized_updates[key] is not None:
                parse_iso8601(normalized_updates[key])
            continue

        if key == "evaluation_score":
            normalized_updates[key] = _normalize_score(value)
            continue

        if key == "recommendation":
            normalized_updates[key] = _normalize_recommendation(value)
            continue

        if key == "status":
            normalized_updates[key] = _normalize_status(value)
            continue

        if key == "updated_at":
            if not isinstance(value, str) or not value.strip():
                raise StorageError(
                    "ERR_INVALID_INPUT", "updated_at must be a non-empty string."
                )
            parse_iso8601(value)
            normalized_updates[key] = value.strip()
            continue

    if (
        "evaluation_score" in normalized_updates
        and "recommendation" not in normalized_updates
    ):
        normalized_updates["recommendation"] = derive_recommendation(
            normalized_updates["evaluation_score"]
        )

    if "updated_at" not in normalized_updates:
        normalized_updates["updated_at"] = utc_now_iso()

    return {
        "id": app_id,
        "updates": normalized_updates,
    }


def validate_archived_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    app_id = _required_string(payload, "id")
    archived_at = payload.get("archived_at")
    if archived_at is None:
        archived_at = utc_now_iso()
    if not isinstance(archived_at, str) or not archived_at.strip():
        raise StorageError(
            "ERR_INVALID_INPUT", "archived_at must be a non-empty string."
        )
    parse_iso8601(archived_at)
    return {
        "id": app_id,
        "archived_at": archived_at.strip(),
    }


def read_events(paths: StoragePaths) -> Tuple[List[Dict[str, Any]], List[str]]:
    ensure_storage_files(paths)
    raw = paths.events_path.read_text(encoding="utf-8")
    if not raw.strip():
        return [], []

    lines = raw.splitlines()
    events: List[Dict[str, Any]] = []
    warnings: List[str] = []
    for index, line in enumerate(lines, start=1):
        stripped = line.strip()
        if not stripped:
            continue
        try:
            event_obj = json.loads(stripped)
        except json.JSONDecodeError:
            if index == len(lines):
                warnings.append("ignored_partial_trailing_event")
                break
            raise StorageError(
                "ERR_CORRUPT_EVENTS",
                "Detected malformed event line before end-of-file.",
                {"line": index},
            )
        if not isinstance(event_obj, dict):
            raise StorageError(
                "ERR_CORRUPT_EVENTS",
                "Detected non-object event entry in events log.",
                {"line": index},
            )
        normalized_event = validate_event_envelope(event_obj)
        events.append(normalized_event)

    return events, warnings


def apply_event(
    model: Dict[str, Dict[str, Any]], event: Dict[str, Any], strict: bool = True
) -> Dict[str, Any] | None:
    event_type = event["event_type"]
    payload = event["payload"]

    if event_type == EVENT_TYPE_APPLICATION_ADDED:
        application_id = payload["id"]
        if strict and application_id in model:
            raise StorageError(
                "ERR_CONFLICT", f"Application already exists: {application_id}"
            )
        model[application_id] = dict(payload)
        return model[application_id]

    if event_type == EVENT_TYPE_APPLICATION_UPDATED:
        application_id = payload["id"]
        current = model.get(application_id)
        if current is None:
            if strict:
                raise StorageError(
                    "ERR_NOT_FOUND",
                    f"Application not found for update: {application_id}",
                )
            return None
        current.update(payload["updates"])
        return current

    if event_type == EVENT_TYPE_APPLICATION_ARCHIVED:
        application_id = payload["id"]
        current = model.get(application_id)
        if current is None:
            if strict:
                raise StorageError(
                    "ERR_NOT_FOUND",
                    f"Application not found for archive: {application_id}",
                )
            return None
        current["status"] = "Withdrawn"
        current["archived_at"] = payload["archived_at"]
        current["updated_at"] = payload["archived_at"]
        return current

    if strict:
        raise StorageError("ERR_INVALID_INPUT", f"Unsupported event_type: {event_type}")
    return None


def rebuild_model(events: Iterable[Dict[str, Any]]) -> Dict[str, Dict[str, Any]]:
    model: Dict[str, Dict[str, Any]] = {}
    for event in events:
        apply_event(model, event, strict=True)
    return model


def sort_applications(applications: Iterable[Dict[str, Any]]) -> List[Dict[str, Any]]:
    def sort_key(application: Dict[str, Any]) -> Tuple[float, str]:
        updated_at = application.get("updated_at")
        if isinstance(updated_at, str) and updated_at.strip():
            timestamp = parse_iso8601(updated_at).timestamp()
        else:
            timestamp = 0.0
        return (timestamp, str(application.get("id", "")))

    return sorted((dict(item) for item in applications), key=sort_key, reverse=True)


def read_read_model(paths: StoragePaths) -> Dict[str, Any]:
    ensure_storage_files(paths)
    if not paths.read_model_path.exists():
        raise StorageError("ERR_CORRUPT_READ_MODEL", "Read model is missing.")
    try:
        payload = json.loads(paths.read_model_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as error:
        raise StorageError(
            "ERR_CORRUPT_READ_MODEL", "Read model JSON is malformed."
        ) from error
    if not isinstance(payload, dict):
        raise StorageError(
            "ERR_CORRUPT_READ_MODEL", "Read model root must be an object."
        )
    applications = payload.get("applications")
    if not isinstance(applications, list):
        raise StorageError(
            "ERR_CORRUPT_READ_MODEL", "Read model must include applications array."
        )
    return payload


def rebuild_and_write_read_model(paths: StoragePaths) -> Dict[str, Any]:
    events, warnings = read_events(paths)
    model = rebuild_model(events)
    read_model = {
        "version": READ_MODEL_VERSION,
        "generated_at": utc_now_iso(),
        "warnings": warnings,
        "applications": sort_applications(model.values()),
    }
    atomic_write_json(paths.read_model_path, read_model)
    return read_model


def load_read_model(paths: StoragePaths) -> Tuple[Dict[str, Any], bool]:
    try:
        return read_read_model(paths), False
    except StorageError as error:
        if error.error_code != "ERR_CORRUPT_READ_MODEL":
            raise
        rebuilt = rebuild_and_write_read_model(paths)
        return rebuilt, True


def build_event_from_input(input_payload: Dict[str, Any]) -> Dict[str, Any]:
    event_type = _required_string(input_payload, "event_type")
    actor_type = _required_string(input_payload, "actor_type")
    payload = input_payload.get("payload")

    if event_type not in EVENT_TYPES:
        raise StorageError("ERR_INVALID_INPUT", f"Unsupported event_type: {event_type}")
    if actor_type not in ACTOR_TYPES:
        raise StorageError("ERR_INVALID_INPUT", f"Unsupported actor_type: {actor_type}")
    if not isinstance(payload, dict):
        raise StorageError("ERR_INVALID_INPUT", "payload must be an object.")
    if (
        event_type == EVENT_TYPE_APPLICATION_ARCHIVED
        and actor_type != ACTOR_TYPE_HUMAN_UI
    ):
        raise StorageError(
            "ERR_POLICY_FORBIDDEN",
            "AI actors cannot archive applications.",
            {"actor_type": actor_type},
        )

    event_timestamp = input_payload.get("timestamp")
    if event_timestamp is None:
        event_timestamp = utc_now_iso()
    if not isinstance(event_timestamp, str) or not event_timestamp.strip():
        raise StorageError(
            "ERR_INVALID_INPUT", "timestamp must be a non-empty string when provided."
        )
    parse_iso8601(event_timestamp)

    event = {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "timestamp": event_timestamp.strip(),
        "actor_type": actor_type,
        "payload_version": PAYLOAD_VERSION,
        "payload": payload,
    }
    return validate_event_envelope(event)


def parse_input_json() -> Dict[str, Any]:
    import sys

    raw = ""
    if len(sys.argv) >= 3 and sys.argv[1] == "--input":
        raw = sys.argv[2]
    elif not sys.stdin.isatty():
        raw = sys.stdin.read()

    if not raw.strip():
        return {}

    try:
        payload = json.loads(raw)
    except json.JSONDecodeError as error:
        raise StorageError("ERR_INVALID_INPUT", "Input must be valid JSON.") from error
    if not isinstance(payload, dict):
        raise StorageError("ERR_INVALID_INPUT", "Input JSON must be an object.")
    return payload


def emit_success(payload: Dict[str, Any]) -> None:
    print(json.dumps(payload, ensure_ascii=True))


def emit_error(error: StorageError) -> None:
    print(
        json.dumps(
            {
                "ok": False,
                "error_code": error.error_code,
                "message": error.message,
                "details": error.details,
            },
            ensure_ascii=True,
        )
    )


def run_with_error_handling(handler) -> None:
    import sys

    try:
        handler()
    except StorageError as error:
        emit_error(error)
        sys.exit(1)


def normalize_for_duplicate(value: str | None) -> str:
    if value is None:
        return ""
    normalized = " ".join(value.lower().split())
    return normalized


def is_archived(application: Dict[str, Any]) -> bool:
    return application.get("status") == "Withdrawn" or bool(
        application.get("archived_at")
    )


def filter_by_recency(
    applications: Iterable[Dict[str, Any]], recency_days: int | None
) -> List[Dict[str, Any]]:
    if recency_days is None:
        return [dict(item) for item in applications]
    threshold = datetime.now(timezone.utc) - timedelta(days=recency_days)
    result: List[Dict[str, Any]] = []
    for application in applications:
        created_at = application.get("created_at")
        if not isinstance(created_at, str):
            continue
        try:
            created = parse_iso8601(created_at)
        except StorageError:
            continue
        if created >= threshold:
            result.append(dict(application))
    return result


def title_similarity(left: str, right: str) -> float:
    left_norm = normalize_for_duplicate(left)
    right_norm = normalize_for_duplicate(right)
    if not left_norm or not right_norm:
        return 0.0
    return SequenceMatcher(None, left_norm, right_norm).ratio()
