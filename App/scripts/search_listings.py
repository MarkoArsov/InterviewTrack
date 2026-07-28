from __future__ import annotations

from typing import Any, Dict, List

from storage_common import (
    filter_by_recency,
    get_storage_paths,
    is_archived,
    load_read_model,
    normalize_for_duplicate,
    parse_input_json,
    run_with_error_handling,
    sort_applications,
    emit_success,
)


def _contains_query(application: Dict[str, Any], query: str) -> bool:
    haystack = " ".join(
        [
            str(application.get("job_title", "")),
            str(application.get("company", "")),
            str(application.get("listing_text", "")),
            str(application.get("notes", "")),
            str(application.get("recommendation", "")),
        ]
    )
    return query in normalize_for_duplicate(haystack)


def main() -> None:
    input_payload = parse_input_json()
    raw_query = input_payload.get("query", "")
    query = normalize_for_duplicate(raw_query if isinstance(raw_query, str) else "")

    include_archived = input_payload.get("include_archived", True)
    if not isinstance(include_archived, bool):
        include_archived = True

    statuses = input_payload.get("statuses")
    normalized_statuses = None
    if isinstance(statuses, list) and statuses:
        normalized_statuses = {str(item) for item in statuses}

    recency_days = input_payload.get("recency_days")
    if not isinstance(recency_days, int) or recency_days <= 0:
        recency_days = None

    paths = get_storage_paths()
    read_model, rebuilt = load_read_model(paths)
    applications = read_model.get("applications", [])
    if not isinstance(applications, list):
        applications = []

    filtered: List[Dict[str, Any]] = []
    for item in applications:
        if not isinstance(item, dict):
            continue
        if not include_archived and is_archived(item):
            continue
        if (
            normalized_statuses is not None
            and str(item.get("status")) not in normalized_statuses
        ):
            continue
        if query and not _contains_query(item, query):
            continue
        filtered.append(dict(item))

    filtered = filter_by_recency(filtered, recency_days)
    filtered = sort_applications(filtered)

    emit_success(
        {
            "ok": True,
            "query": raw_query if isinstance(raw_query, str) else "",
            "matches": filtered,
            "count": len(filtered),
            "meta": {
                "rebuilt_read_model": rebuilt,
                "statuses": sorted(normalized_statuses)
                if normalized_statuses is not None
                else None,
                "include_archived": include_archived,
                "recency_days": recency_days,
            },
        }
    )


if __name__ == "__main__":
    run_with_error_handling(main)
