from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from storage_common import (
    StorageError,
    get_storage_paths,
    load_read_model,
    normalize_for_duplicate,
    parse_input_json,
    parse_iso8601,
    run_with_error_handling,
    title_similarity,
    emit_success,
)


def _normalize_url(value: str | None) -> str:
    if value is None:
        return ""
    stripped = value.strip().lower()
    if not stripped:
        return ""
    if stripped.startswith("https://"):
        stripped = stripped[len("https://") :]
    elif stripped.startswith("http://"):
        stripped = stripped[len("http://") :]
    return stripped.rstrip("/")


def _within_window(created_at: Any, threshold: datetime) -> bool:
    if not isinstance(created_at, str):
        return False
    try:
        created = parse_iso8601(created_at)
    except StorageError:
        return False
    return created >= threshold


def main() -> None:
    input_payload = parse_input_json()

    raw_title = input_payload.get("job_title")
    if not isinstance(raw_title, str) or not raw_title.strip():
        raise StorageError(
            "ERR_INVALID_INPUT", "job_title is required for duplicate check."
        )
    target_title = raw_title.strip()

    raw_company = input_payload.get("company")
    target_company = raw_company.strip() if isinstance(raw_company, str) else ""

    raw_url = input_payload.get("listing_url")
    target_url = raw_url.strip() if isinstance(raw_url, str) else ""

    window_days = input_payload.get("window_days", 30)
    if not isinstance(window_days, int) or window_days <= 0:
        window_days = 30

    threshold = datetime.now(timezone.utc) - timedelta(days=window_days)

    paths = get_storage_paths()
    read_model, rebuilt = load_read_model(paths)

    applications = read_model.get("applications", [])
    if not isinstance(applications, list):
        applications = []

    normalized_target_company = normalize_for_duplicate(target_company)
    normalized_target_url = _normalize_url(target_url)

    matches: List[Dict[str, Any]] = []
    for item in applications:
        if not isinstance(item, dict):
            continue
        if not _within_window(item.get("created_at"), threshold):
            continue

        reasons: List[str] = []
        confidence = 0.0

        existing_url = _normalize_url(
            item.get("listing_url")
            if isinstance(item.get("listing_url"), str)
            else None
        )
        if (
            normalized_target_url
            and existing_url
            and normalized_target_url == existing_url
        ):
            reasons.append("exact_listing_url")
            confidence = max(confidence, 1.0)

        existing_company = normalize_for_duplicate(
            item.get("company") if isinstance(item.get("company"), str) else None
        )
        company_match = bool(
            normalized_target_company and existing_company == normalized_target_company
        )
        if company_match:
            reasons.append("same_company")
            confidence = max(confidence, 0.7)

        existing_title = (
            item.get("job_title") if isinstance(item.get("job_title"), str) else ""
        )
        similarity = title_similarity(target_title, existing_title)
        if similarity >= 0.72:
            reasons.append("similar_title")
            confidence = max(confidence, similarity)

        is_duplicate = False
        if "exact_listing_url" in reasons:
            is_duplicate = True
        elif company_match and similarity >= 0.62:
            is_duplicate = True

        if not is_duplicate:
            continue

        matches.append(
            {
                "id": item.get("id"),
                "job_title": item.get("job_title"),
                "company": item.get("company"),
                "status": item.get("status"),
                "created_at": item.get("created_at"),
                "confidence": round(confidence, 3),
                "reasons": reasons,
            }
        )

    matches.sort(key=lambda match: float(match.get("confidence", 0.0)), reverse=True)

    emit_success(
        {
            "ok": True,
            "duplicate_found": len(matches) > 0,
            "matches": matches,
            "meta": {
                "rebuilt_read_model": rebuilt,
                "window_days": window_days,
                "threshold": threshold.isoformat().replace("+00:00", "Z"),
            },
        }
    )


if __name__ == "__main__":
    run_with_error_handling(main)
