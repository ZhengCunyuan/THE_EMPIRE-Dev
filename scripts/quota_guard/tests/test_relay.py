from __future__ import annotations

import hashlib
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
import uuid
import zipfile
from contextlib import contextmanager
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
TEST_ROOT = Path(__file__).resolve().parent / "_tmp"
TEST_ROOT.mkdir(exist_ok=True)


@contextmanager
def _tmpdir():
    # Created with the normal workspace ACL; Python's mkdtemp 0700 mode is rejected by the Windows sandbox.
    p = TEST_ROOT / ("t" + uuid.uuid4().hex[:10])
    p.mkdir()
    try:
        yield str(p)
    finally:
        shutil.rmtree(p, ignore_errors=True)

from scripts.quota_guard.dsh_balance import parse_simple_yaml, read_account_grant, BalanceError
from scripts.quota_guard.engine import Relay, compute_burn, evaluate_state
from scripts.quota_guard import antigravity
from scripts.quota_guard.packager import build_handoff, verify_archive


class BalanceTests(unittest.TestCase):
    def test_parse_dsh_credentials_shape(self):
        text = (
            "version: 1\n"
            "records:\n"
            "  client-connection/browser-session:\n"
            "    kind: grant\n"
            "    payload:\n"
            "      version: 1\n"
            "      secret: abcdef\n"
            "  deepseek-account-platform/default:\n"
            "    kind: grant\n"
            "    payload:\n"
            "      version: 1\n"
            "      token: 'tok-123'\n"
            "      issuer: https://platform.deepseek.com\n"
            "  deepseek-account-platform/device:\n"
            "    kind: grant\n"
            "    payload:\n"
            "      id: dev\n"
        )
        doc = parse_simple_yaml(text)
        self.assertEqual(doc["records"]["deepseek-account-platform/default"]["payload"]["token"], "tok-123")
        with _tmpdir() as td:
            p = Path(td) / ".credentials.yaml"
            p.write_text(text, encoding="utf-8")
            token, issuer = read_account_grant(p)
            self.assertEqual(token, "tok-123")
            self.assertEqual(issuer, "https://platform.deepseek.com")

    def test_missing_grant(self):
        with _tmpdir() as td:
            p = Path(td) / ".credentials.yaml"
            p.write_text("version: 1\nrecords: {}\n", encoding="utf-8")
            with self.assertRaises(BalanceError):
                read_account_grant(p)


class BurnTests(unittest.TestCase):
    def test_burn_and_runway(self):
        now = 1_800_000_000.0
        samples = [{"ts": now - 600 + i * 60, "balance": str(Decimal("20") - Decimal("0.2") * i)} for i in range(11)]
        b = compute_burn(samples, now, 30, 2)
        self.assertTrue(b["enough_data"])
        self.assertAlmostEqual(float(b["burn_per_minute"]), 0.2, places=6)
        self.assertAlmostEqual(b["runway_minutes"], 18.0 / 0.2, places=1)

    def test_insufficient_span(self):
        now = 1_800_000_000.0
        b = compute_burn([{"ts": now - 30, "balance": "8"}, {"ts": now, "balance": "7.9"}], now, 30, 2)
        self.assertFalse(b["enough_data"])

    def test_topup_starts_new_segment(self):
        now = 1_800_000_000.0
        samples = [
            {"ts": now - 600, "balance": "20"}, {"ts": now - 540, "balance": "10"},
            {"ts": now - 300, "balance": "100"}, {"ts": now - 240, "balance": "99"},
            {"ts": now - 180, "balance": "98"}, {"ts": now - 120, "balance": "97"},
        ]
        b = compute_burn(samples, now, 30, 2)
        self.assertTrue(b["enough_data"])
        self.assertEqual(b["samples"], 4)
        self.assertEqual(Decimal(b["burned"]), Decimal("3"))

    def test_evaluate_thresholds(self):
        mon = {"warn_balance": 20, "handoff_balance": 10, "warn_runway_minutes": 30, "handoff_runway_minutes": 15}
        self.assertEqual(evaluate_state(Decimal("50"), {"enough_data": False}, mon)[0], "normal")
        self.assertEqual(evaluate_state(Decimal("15"), {"enough_data": False}, mon)[0], "warn")
        self.assertEqual(evaluate_state(Decimal("8.5"), {"enough_data": False}, mon)[0], "handoff")
        burn = {"enough_data": True, "runway_minutes": 12.0}
        self.assertEqual(evaluate_state(Decimal("50"), burn, mon)[0], "handoff")
        burn["runway_minutes"] = 25.0
        self.assertEqual(evaluate_state(Decimal("50"), burn, mon)[0], "warn")


class AntigravityTests(unittest.TestCase):
    def test_select_model_respects_buckets_and_floor(self):
        groups = [
            {"name": "Gemini Models", "buckets": [
                {"id": "w", "window": "weekly", "remaining_fraction": 0.98},
                {"id": "5h", "window": "5h", "remaining_fraction": 0.05}]},
            {"name": "Claude and GPT models", "buckets": [
                {"id": "cw", "window": "weekly", "remaining_fraction": 1.0},
                {"id": "c5", "window": "5h", "remaining_fraction": 1.0}]},
        ]
        cfg = {"model_candidates": ["gemini-4-neon-high", "claude-sonnet-5-5-high"], "min_remaining_fraction": 0.15}
        choice = antigravity.select_model(cfg, {"ok": True, "groups": groups})
        self.assertEqual(choice["model"], "claude-sonnet-5-5-high")
        self.assertIsNone(antigravity.select_model({"model_candidates": ["gemini-4-neon-high"], "min_remaining_fraction": 0.15}, {"ok": True, "groups": groups}))


class RelayStateMachineTests(unittest.TestCase):
    def _fixture(self, td: str, **mon_overrides):
        ws = Path(td)
        (ws / "scripts").mkdir()
        (ws / "task").mkdir()
        cfg = {
            "schema": 1, "workspace": str(ws),
            "task": {"id": "t", "name": "test task", "root": "task", "deliverable": "task/out.mp4"},
            "monitor": {"currency": "CNY", "poll_interval_seconds": 1, "warn_balance": 20, "handoff_balance": 10,
                        "warn_runway_minutes": 30, "handoff_runway_minutes": 15, "rate_window_minutes": 30,
                        "rate_min_span_minutes": 2, "alert_repeat_minutes": 30, "rearm_balance": 40, **mon_overrides},
            "handoff": {"enabled": False, "state_dir": "production/quota_guard/state", "handoff_dir": "production/quota_guard/handoff"},
            "antigravity": {},
        }
        cp = ws / "config.json"
        cp.write_text(json.dumps(cfg), encoding="utf-8")
        return str(cp), cfg

    def test_poll_normal_warn_handoff_and_unknown(self):
        with _tmpdir() as td:
            cp, _ = self._fixture(td)
            r = Relay(cp)
            ok = lambda bal: {"ok": True, "fetched_at": "x", "issuer": "https://platform.deepseek.com",
                              "normal_wallets": [{"currency": "CNY", "balance": bal}], "bonus_wallets": [], "total_costs": []}
            d = r.poll_once(override_balance=ok("50"))
            self.assertEqual(d["state"], "normal")
            d = r.poll_once(override_balance=ok("15"))
            self.assertEqual(d["state"], "warn")
            self.assertEqual(d["handoff"]["status"], "idle")
            d = r.poll_once(override_balance=ok("8.5"))
            self.assertEqual(d["state"], "handoff")
            self.assertEqual(d["handoff"]["status"], "idle")  # disabled in fixture
            d = r.poll_once(override_balance={"ok": False, "error": "network", "fetched_at": "x"})
            self.assertEqual(d["state"], "unknown")
            self.assertFalse(d["balance"]["ok"])


class PackagerTests(unittest.TestCase):
    def test_build_small_archive_and_verify(self):
        with _tmpdir() as td:
            ws = Path(td)
            (ws / "scripts").mkdir()
            (ws / "scripts" / ".env").write_text("SECRET=should_not_archive\n", encoding="utf-8")
            (ws / "src").mkdir()
            (ws / "src" / "main.c").write_text("int main(void){return 0;}\n", encoding="utf-8")
            (ws / "README.md").write_text("# fixture readme\n", encoding="utf-8")
            task = ws / "production" / "final_film" / "V2_150s"
            (task / "logs").mkdir(parents=True)
            (task / "DECISION_LOG.md").write_text("# log\n- line one\n- line two\n", encoding="utf-8")
            (task / "clip.bin").write_bytes(os.urandom(200_000))
            (task / "notes.md").write_text("hello handoff\n" * 100, encoding="utf-8")
            cfg = {
                "schema": 1, "workspace": str(ws),
                "task": {"id": "fixture", "name": "fixture task", "root": "production/final_film/V2_150s", "deliverable": "x.mp4"},
                "monitor": {"currency": "CNY", "warn_balance": 20, "handoff_balance": 10},
                "handoff": {"enabled": True, "include_sessions": False, "include_dirs": ["src", "scripts"], "include_files": ["scripts/.env", "README.md"],
                            "state_dir": "production/quota_guard/state", "handoff_dir": "production/quota_guard/handoff"},
            }
            run_dir = ws / "production" / "quota_guard" / "handoff" / "run-test"
            trigger = {"run_id": "run-test", "reason": "unit test", "balance_display": "8.50", "currency": "CNY",
                       "burn_summary": "unit", "antigravity_quota_summary": "unit", "workspace": str(ws)}
            info = build_handoff(ws, cfg, trigger, run_dir)
            self.assertTrue(Path(info["archive_path"]).is_file())
            self.assertEqual(info["file_count"], info["zip_members"] - 1)  # manifest itself is not a payload row
            v = verify_archive(info["archive_path"])
            self.assertTrue(v["crc_ok"])
            self.assertEqual(v["archive_sha256"], info["archive_sha256"])
            with zipfile.ZipFile(info["archive_path"]) as zf:
                names = set(zf.namelist())
                self.assertIn("production/final_film/V2_150s/notes.md", names)
                self.assertIn("src/main.c", names)
                self.assertIn("README.md", names)
                self.assertIn("_handoff/MANIFEST.json", names)
                self.assertIn("HANDOFF_TO_ANTIGRAVITY.md", names)
                self.assertIn("production/final_film/V2_150s/logs/HANDOFF_FROM_DSH_run-test.md", names)
                self.assertNotIn("scripts/.env", names)
                manifest = json.loads(zf.read("_handoff/MANIFEST.json"))
                by = {e["path"]: e for e in manifest["entries"]}
                raw = zf.read("src/main.c")
                self.assertEqual(by["src/main.c"]["sha256"], hashlib.sha256(raw).hexdigest())
            external = json.loads((run_dir / "MANIFEST.json").read_text(encoding="utf-8"))
            self.assertEqual(external["archive"]["sha256"], info["archive_sha256"])
            brief = (run_dir / "HANDOFF_TO_ANTIGRAVITY.md").read_text(encoding="utf-8")
            self.assertIn(info["archive_sha256"], brief)
            self.assertNotIn("@@ARCHIVE_SHA@@", brief)


if __name__ == "__main__":
    unittest.main(verbosity=2)
