#!/usr/bin/env python3
"""DSH quota watchdog and Antigravity relay CLI.

Usage:
  python scripts/quota_guard/relay.py watch          # continuous foreground daemon
  python scripts/quota_guard/relay.py once           # one poll, then exit
  python scripts/quota_guard/relay.py status         # print live status
  python scripts/quota_guard/relay.py check          # read-only live balance check
  python scripts/quota_guard/relay.py handoff-now    # force package + dispatch now
  python scripts/quota_guard/relay.py verify-zip <archive>
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.quota_guard.common import NamedMutex, atomic_write_json, iso_cst, iso_utc, is_pid_alive, load_json
from scripts.quota_guard.dsh_balance import fetch_dsh_balance, wallet_total
from scripts.quota_guard.engine import Relay, compute_burn, evaluate_state
from scripts.quota_guard import antigravity
from decimal import Decimal


def default_config() -> Path:
    return Path(__file__).resolve().parent / "config.json"


def cmd_watch(args: argparse.Namespace) -> int:
    mutex = NamedMutex()
    if mutex.already_exists:
        print("quota_guard watchdog already running (named mutex exists); exit")
        mutex.close()
        return 0
    relay = Relay(args.config)
    relay.state_dir.mkdir(parents=True, exist_ok=True)
    pid_file = relay.state_dir / "watchdog.pid"
    try:
        pid_file.write_text(str(os.getpid()), encoding="ascii")
    except OSError:
        pass
    relay.log(f"watchdog START pid={os.getpid()} config={relay.config_path} poll={relay.mon.get('poll_interval_seconds')}s")
    stop_file = relay.state_dir / "STOP"
    if stop_file.exists():
        try:
            stop_file.unlink()
        except OSError:
            pass
    try:
        while True:
            if stop_file.exists():
                relay.log("STOP file observed; watchdog exiting")
                break
            try:
                relay.poll_once()
            except Exception as exc:
                relay.log(f"poll exception {type(exc).__name__}: {exc}\n{traceback.format_exc()[-2000:]}")
            interval = float(relay.mon.get("poll_interval_seconds", 20))
            deadline = time.time() + interval
            while time.time() < deadline:
                if stop_file.exists():
                    break
                time.sleep(min(1.0, max(0.05, deadline - time.time())))
    except KeyboardInterrupt:
        relay.log("watchdog interrupted; exiting")
    finally:
        mutex.close()
        try:
            if pid_file.exists() and pid_file.read_text(encoding="ascii").strip() == str(os.getpid()):
                pid_file.unlink()
        except OSError:
            pass
    return 0


def cmd_once(args: argparse.Namespace) -> int:
    relay = Relay(args.config)
    doc = relay.poll_once()
    b = doc.get("balance") or {}
    print(f"state={doc.get('state')} balance={b.get('display_total', '?')} {b.get('currency', '')} handoff={doc.get('handoff', {}).get('status', 'idle')}")
    return 0 if doc.get("state") != "unknown" else 1


def cmd_check(args: argparse.Namespace) -> int:
    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    mon = cfg["monitor"]
    currency = mon.get("currency", "CNY")
    snap = fetch_dsh_balance(timeout=float(mon.get("http_timeout_seconds", 15)))
    if not snap.get("ok"):
        print(json.dumps({"ok": False, "error": snap.get("error"), "detail": snap.get("detail")}, ensure_ascii=False))
        return 1
    normal, bonus, total = wallet_total(snap, currency)
    state, reasons, handoff_reasons = evaluate_state(total, {"enough_data": False}, mon)
    print(f"DSH {currency} total={total:.8f} normal={normal:.8f} bonus={bonus:.8f}")
    print(f"thresholds warn_balance={mon.get('warn_balance')} handoff_balance={mon.get('handoff_balance')} "
          f"warn_runway={mon.get('warn_runway_minutes')}m handoff_runway={mon.get('handoff_runway_minutes')}m rearm={mon.get('rearm_balance')}")
    print(f"assessment (absolute thresholds only)={state} reasons={','.join(reasons) or '-'}")
    agy = antigravity.resolve_agy(cfg.get("antigravity") or {})
    if agy:
        u = antigravity.get_usage(agy)
        if u.get("ok"):
            ch = antigravity.select_model(cfg.get("antigravity") or {}, u)
            print("antigravity quota: " + antigravity.quota_summary(u["groups"]))
            print("antigravity choice: " + (json.dumps(ch, ensure_ascii=False) if ch else "none eligible"))
        else:
            print(f"antigravity usage failed: {u.get('error')}")
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    ws = Path(cfg["workspace"]).resolve()
    hcfg = cfg["handoff"]
    sd = ws / hcfg.get("state_dir", "production/quota_guard/state")
    doc = load_json(sd / "status.json")
    hs = load_json(sd / "handoff_state.json")
    if not doc:
        print(f"no status yet: {sd / 'status.json'}")
        if hs:
            print(json.dumps(hs, ensure_ascii=False, indent=2))
        return 0
    b = doc.get("balance") or {}
    burn = doc.get("burn") or {}
    pid = doc.get("monitor_pid")
    print(f"updated: {doc.get('updated_cst')}  state: {doc.get('state')}  armed: {doc.get('armed')}  monitor_pid: {pid} ({'alive' if is_pid_alive(pid) else 'not running'})")
    if b.get("ok"):
        print(f"DSH balance: {b.get('display_total')} {b.get('currency')} = normal {b.get('display_normal')} + bonus {b.get('display_bonus')} ; total spent {b.get('display_total_cost')}")
    else:
        print(f"DSH balance unavailable: {b.get('error')} {b.get('detail', '')}")
    if burn.get("enough_data"):
        print(f"burn: {burn.get('burn_per_minute')} {b.get('currency', '')}/min over {burn.get('elapsed_minutes')} min ({burn.get('samples')} samples); runway: {burn.get('runway_minutes')} min")
    else:
        print(f"burn: collecting samples ({burn.get('samples', 0)} so far)")
    h = doc.get("handoff") or {}
    print(f"handoff: status={h.get('status', 'idle')} run_id={h.get('run_id', '-')} attempts={h.get('attempts', 0)}")
    if hs:
        for k in ("stage", "files_done", "files_total", "bytes_done", "archive_path", "archive_sha256", "archive_bytes", "file_count", "model", "conversation_id", "exit_code", "worker_pid", "antigravity_pid", "elapsed_seconds", "error"):
            if hs.get(k) not in (None, ""):
                print(f"  {k}: {hs.get(k)}")
        if hs.get("worker_pid"):
            print(f"  worker_alive: {is_pid_alive(hs.get('worker_pid'))}")
    print(f"status_file: {sd / 'STATUS.md'}")
    return 0


def cmd_handoff_now(args: argparse.Namespace) -> int:
    relay = Relay(args.config)
    snap = fetch_dsh_balance(timeout=float(relay.mon.get("http_timeout_seconds", 15)))
    extra = None
    if snap.get("ok"):
        currency = relay.mon.get("currency", "CNY")
        normal, bonus, total = wallet_total(snap, currency)
        cost = next((c.get("amount", "0") for c in snap.get("total_costs") or [] if c.get("currency") == currency), "0")
        bi = {"ok": True, "total": format(total, "f"), "normal": format(normal, "f"), "bonus": format(bonus, "f"),
              "display_total": f"{total:.2f}", "display_normal": f"{normal:.2f}", "display_bonus": f"{bonus:.2f}",
              "total_cost": cost}
        extra = relay._trigger_extra(bi, {"enough_data": False, "samples": 0, "window_minutes": relay.mon.get("rate_window_minutes", 30)},
                                     "handoff", ["manual"], currency)
    res = relay.force_handoff(args.reason or "manual operator trigger", trigger_extra=extra)
    print(json.dumps(res, ensure_ascii=False))
    return 0 if res.get("ok") else 1


def cmd_verify_zip(args: argparse.Namespace) -> int:
    from scripts.quota_guard.packager import verify_archive
    v = verify_archive(args.archive)
    print(json.dumps(v, ensure_ascii=False, indent=2))
    return 0 if v.get("crc_ok") else 1


def main() -> int:
    ap = argparse.ArgumentParser(description="DSH quota watchdog + Antigravity handoff relay")
    ap.add_argument("--config", default=str(default_config()))
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("watch").set_defaults(func=cmd_watch)
    sub.add_parser("once").set_defaults(func=cmd_once)
    sub.add_parser("check").set_defaults(func=cmd_check)
    sub.add_parser("status").set_defaults(func=cmd_status)
    hn = sub.add_parser("handoff-now")
    hn.add_argument("--reason", default="manual operator trigger")
    hn.set_defaults(func=cmd_handoff_now)
    vz = sub.add_parser("verify-zip")
    vz.add_argument("archive")
    vz.set_defaults(func=cmd_verify_zip)
    args = ap.parse_args()
    if not getattr(args, "func", None):
        ap.print_help()
        return 2
    return int(args.func(args) or 0)


if __name__ == "__main__":
    sys.exit(main())
