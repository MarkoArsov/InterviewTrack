from __future__ import annotations

from storage_common import (
    FileLock,
    emit_success,
    get_storage_paths,
    rebuild_and_write_read_model,
    run_with_error_handling,
)


def main() -> None:
    paths = get_storage_paths()
    with FileLock(paths.lock_path):
        read_model = rebuild_and_write_read_model(paths)

    emit_success(
        {
            "ok": True,
            "rebuilt": True,
            "applications_count": len(read_model.get("applications", [])),
            "read_model_path": str(paths.read_model_path),
            "events_path": str(paths.events_path),
        }
    )


if __name__ == "__main__":
    run_with_error_handling(main)
