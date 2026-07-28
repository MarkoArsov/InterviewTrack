from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict


SCRIPTS_DIR = Path(__file__).resolve().parents[1]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


class StorageScriptsTestCase(unittest.TestCase):
    def setUp(self) -> None:
        self._temp_dir = tempfile.TemporaryDirectory()
        self.data_dir = Path(self._temp_dir.name)

    def tearDown(self) -> None:
        self._temp_dir.cleanup()

    def _run_script(
        self, script_name: str, payload: Dict[str, Any], expect_ok: bool = True
    ) -> Dict[str, Any]:
        env = os.environ.copy()
        env["INTERVIEWTRACK_DATA_DIR"] = str(self.data_dir)
        result = subprocess.run(
            [sys.executable, str(SCRIPTS_DIR / script_name)],
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            check=False,
            env=env,
        )

        stdout = result.stdout.strip()
        parsed = json.loads(stdout) if stdout else {}

        if expect_ok:
            self.assertEqual(
                result.returncode,
                0,
                msg=f"Expected success for {script_name}, stderr={result.stderr}, stdout={result.stdout}",
            )
            self.assertTrue(
                parsed.get("ok"), msg=f"Expected ok=true response for {script_name}"
            )
        else:
            self.assertNotEqual(
                result.returncode, 0, msg=f"Expected failure for {script_name}"
            )
            self.assertFalse(
                parsed.get("ok", False),
                msg=f"Expected ok=false response for {script_name}",
            )

        return parsed

    def _create_add_event_payload(
        self, application_id: str, title: str = "Frontend Engineer"
    ) -> Dict[str, Any]:
        timestamp = now_iso()
        return {
            "event_type": "application_added",
            "actor_type": "ai_agent",
            "payload": {
                "id": application_id,
                "job_title": title,
                "company": "Acme",
                "listing_text": "Role details",
                "listing_url": "https://example.com/role",
                "evaluation_score": 7,
                "recommendation": "APPLY",
                "status": "Evaluating",
                "notes": "AI summary",
                "created_at": timestamp,
                "updated_at": timestamp,
            },
        }

    def test_add_and_read_roundtrip(self) -> None:
        application_id = str(uuid.uuid4())
        self._run_script(
            "append_event.py", self._create_add_event_payload(application_id)
        )

        read_response = self._run_script("read_listings.py", {})
        applications = read_response.get("applications", [])
        self.assertEqual(len(applications), 1)
        self.assertEqual(applications[0].get("id"), application_id)

    def test_ai_actor_cannot_archive(self) -> None:
        application_id = str(uuid.uuid4())
        self._run_script(
            "append_event.py", self._create_add_event_payload(application_id)
        )

        archive_response = self._run_script(
            "append_event.py",
            {
                "event_type": "application_archived",
                "actor_type": "ai_agent",
                "payload": {
                    "id": application_id,
                    "archived_at": now_iso(),
                },
            },
            expect_ok=False,
        )
        self.assertEqual(archive_response.get("error_code"), "ERR_POLICY_FORBIDDEN")

    def test_rebuild_recovers_missing_read_model(self) -> None:
        application_id = str(uuid.uuid4())
        self._run_script(
            "append_event.py", self._create_add_event_payload(application_id)
        )

        read_model_path = self.data_dir / "applications.current.json"
        if read_model_path.exists():
            read_model_path.unlink()

        read_response = self._run_script("read_listings.py", {})
        self.assertTrue(read_response.get("meta", {}).get("rebuilt_read_model"))
        applications = read_response.get("applications", [])
        self.assertEqual(len(applications), 1)
        self.assertEqual(applications[0].get("id"), application_id)

    def test_duplicate_check_flags_similar_listing(self) -> None:
        application_id = str(uuid.uuid4())
        self._run_script(
            "append_event.py",
            self._create_add_event_payload(
                application_id, title="Senior Frontend Engineer"
            ),
        )

        duplicate_response = self._run_script(
            "check_duplicate.py",
            {
                "job_title": "Frontend Engineer",
                "company": "Acme",
                "listing_url": "https://example.com/role",
                "window_days": 30,
            },
        )
        self.assertTrue(duplicate_response.get("duplicate_found"))
        self.assertGreaterEqual(len(duplicate_response.get("matches", [])), 1)

    def test_parallel_adds_do_not_drop_records(self) -> None:
        count = 20

        def worker(index: int) -> None:
            application_id = str(uuid.uuid4())
            payload = self._create_add_event_payload(
                application_id, title=f"Role {index}"
            )
            self._run_script("append_event.py", payload)

        with ThreadPoolExecutor(max_workers=8) as executor:
            futures = [executor.submit(worker, index) for index in range(count)]
            for future in futures:
                future.result()

        read_response = self._run_script("read_listings.py", {})
        applications = read_response.get("applications", [])
        self.assertEqual(len(applications), count)
        ids = {item.get("id") for item in applications}
        self.assertEqual(len(ids), count)


if __name__ == "__main__":
    unittest.main()
