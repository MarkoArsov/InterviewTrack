from __future__ import annotations

from typing import Any, Dict, List

from storage_common import (
    emit_success,
    ensure_storage_files,
    get_storage_paths,
    is_archived,
    load_read_model,
    parse_input_json,
    run_with_error_handling,
)


def main() -> None:
    input_payload = parse_input_json()
    include_archived = input_payload.get("include_archived", True)
    if not isinstance(include_archived, bool):
        include_archived = True

    paths = get_storage_paths()
    ensure_storage_files(paths)
    read_model, rebuilt = load_read_model(paths)

    applications = read_model.get("applications", [])
    if not isinstance(applications, list):
        applications = []

    result: List[Dict[str, Any]] = []
    for item in applications:
        if not isinstance(item, dict):
            continue
        if not include_archived and is_archived(item):
            continue
        result.append(dict(item))

    emit_success(
        {
            "ok": True,
            "applications": result,
            "meta": {
                "rebuilt_read_model": rebuilt,
                "read_model_path": str(paths.read_model_path),
                "events_path": str(paths.events_path),
            },
        }
    )


if __name__ == "__main__":
    run_with_error_handling(main)
