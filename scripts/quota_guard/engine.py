"""Polling engine, state machine, alerts, and handoff launch."""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import uuid
from datetime import datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from .common import (
    CST, append_jsonl, atomic_write_json, atomic_write_text, iso_cst, iso_utc,
    is_pid_alive, load_json, read_jsonl, rewrite_jsonl, utc_now,
)
from .dsh_balance import BalanceError, fetch_dsh_balance, wallet_total
from . import antigravity

CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0
CREATE_NEW_PROCESS_GROUP = 0x00000200 if os.name == "nt" else 0
ACTIVE_HANDOFF_STATES = {"starting", "packaging", "verifying", "packaged", "preflight", "dispatching", "running"}
TERMINAL_HANDOFF_STATES = {"completed", "failed", "blocked"}
TOL = Decimal("0.0000001")


def _d(value: Decimal) -> str:
    return format(value, "f")


def compute_burn(samples: list[dict[str, Any]], now_epoch: float, window_minutes: float, min_span_minutes: float) -> dict[str, Any]:
    """Balance burn rate over the current depletion segment inside the sliding window.

    A balance increase is a top-up and starts a new segment. Returns no rate while
    there are too few samples or the observed span is below min_span_minutes.
    """
    cutoff = now_epoch - window_minutes * 60.0
    recent: list[tuple[float, Decimal]] = []
    for s in samples:
        try:
            ts = float(s["ts"])
            bal = Decimal(str(s["balance"]))
        except (KeyError, ValueError, InvalidOperation, TypeError):
            continue
        if cutoff <= ts <= now_epoch + 10.0:
            recent.append((ts, bal))
    recent.sort(key=lambda x: x[0])
    if not recent:
        return {"enough_data": False, "samples": 0, "window_minutes": window_minutes}
    start_idx = 0
    for i in range(1, len(recent)):
        if recent[i][1] > recent[i - 1][1] + TOL:
            start_idx = i
    seg = recent[start_idx:]
    if len(seg) < 2:
        return {"enough_data": False, "samples": len(seg), "window_minutes": window_minutes}
    elapsed = (seg[-1][0] - seg[0][0]) / 60.0
    if elapsed < min_span_minutes or elapsed <= 0:
        return {"enough_data": False, "samples": len(seg), "window_minutes": window_minutes,
                "elapsed_minutes": round(elapsed, 3)}
    burned = seg[0][1] - seg[-1][1]
    if burned < 0:
        burned = Decimal("0")
    rate = burned / Decimal(str(elapsed))
    runway: float | None = None
    if rate > 0:
        runway = float(seg[-1][1] / rate)
    return {
        "enough_data": True,
        "samples": len(seg),
        "window_minutes": window_minutes,
        "elapsed_minutes": round(elapsed, 3),
        "burned": _d(burned),
        "burn_per_minute": _d(rate),
        "runway_minutes": round(runway, 2) if runway is not None else None,
        "last_balance": _d(seg[-1][1]),
    }


def evaluate_state(total: Decimal, burn: dict[str, Any], mon: dict[str, Any]) -> tuple[str, list[str], list[str]]:
    warn_b = Decimal(str(mon.get("warn_balance", 0)))
    handoff_b = Decimal(str(mon.get("handoff_balance", 0)))
    warn_runway = float(mon.get("warn_runway_minutes", 0))
    handoff_runway = float(mon.get("handoff_runway_minutes", 0))
    warn_reasons: list[str] = []
    handoff_reasons: list[str] = []
    if total <= handoff_b:
        handoff_reasons.append("balance<=handoff")
    if total <= 0:
        handoff_reasons.append("balance_depleted")
    if total <= warn_b:
        warn_reasons.append("balance<=warn")
    runway = burn.get("runway_minutes") if burn.get("enough_data") else None
    if isinstance(runway, (int, float)):
        if warn_runway > 0 and runway <= warn_runway:
            warn_reasons.append("runway<=warn")
        if handoff_runway > 0 and runway <= handoff_runway:
            handoff_reasons.append("runway<=handoff")
    if handoff_reasons:
        return "handoff", handoff_reasons + warn_reasons, handoff_reasons
    if warn_reasons:
        return "warn", warn_reasons, []
    return "normal", [], []


def _attempts_of(hs: dict[str, Any]) -> int:
    try:
        return int(hs.get("attempts") or hs.get("attempt") or 0)
    except (TypeError, ValueError):
        return 0


class Relay:
    def __init__(self, config_path: str | os.PathLike[str]) -> None:
        self.config_path = Path(config_path).resolve()
        self.cfg = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.workspace = Path(self.cfg["workspace"]).resolve()
        hcfg = self.cfg["handoff"]
        self.state_dir = (self.workspace / hcfg.get("state_dir", "production/quota_guard/state")).resolve()
        self.handoff_dir = (self.workspace / hcfg.get("handoff_dir", "production/quota_guard/handoff")).resolve()
        self.state_dir.mkdir(parents=True, exist_ok=True)
        self.handoff_dir.mkdir(parents=True, exist_ok=True)
        self.internal_path = self.state_dir / "relay_state.json"
        self.handoff_state_path = self.state_dir / "handoff_state.json"
        self.status_path = self.state_dir / "status.json"
        self.samples_path = self.state_dir / "samples.jsonl"
        self.events_path = self.state_dir / "events.jsonl"
        self.log_path = self.state_dir / "relay.log"
        self.script_dir = Path(__file__).resolve().parent
        self.notify_script = self.workspace / "scripts" / "notify.py"
        self.mon = self.cfg["monitor"]
        self.hcfg = self.cfg["handoff"]
        self.acfg = self.cfg.get("antigravity") or {}

    # ---------------- logging / audit ----------------
    def log(self, message: str) -> None:
        line = f"{iso_cst()} {message}"
        try:
            with open(self.log_path, "a", encoding="utf-8", newline="\n") as fh:
                fh.write(line + "\n")
        except OSError:
            pass
        try:
            print(line, flush=True)
        except Exception:
            pass

    def event(self, kind: str, **fields: Any) -> None:
        row = {"ts": iso_utc(), "kind": kind, **fields}
        try:
            append_jsonl(self.events_path, row)
        except OSError:
            pass

    def notify(self, event_name: str, title: str, message: str) -> dict[str, Any]:
        """Send project email through the existing scripts/notify.py convention."""
        result: dict[str, Any] = {"ok": False, "title": title, "event": event_name}
        if not self.notify_script.is_file():
            result["detail"] = "notify.py missing"
            return result
        try:
            cp = subprocess.run(
                [sys.executable, str(self.notify_script), event_name, title, message],
                cwd=str(self.workspace), capture_output=True, timeout=75, creationflags=CREATE_NO_WINDOW,
            )
            out = (cp.stdout or b"").decode("utf-8", errors="replace").strip()
            err = (cp.stderr or b"").decode("utf-8", errors="replace").strip()
            result.update({"ok": cp.returncode == 0, "returncode": cp.returncode, "stdout": out[-800:], "stderr": err[-800:]})
        except subprocess.TimeoutExpired:
            result["detail"] = "notify timeout"
        except OSError as exc:
            result["detail"] = type(exc).__name__
        self.event("notify", name=event_name, title=title, ok=result.get("ok"), detail=result.get("stdout") or result.get("stderr") or result.get("detail", ""))
        return result

    # ---------------- state helpers ----------------
    def _load_internal(self) -> dict[str, Any]:
        s = load_json(self.internal_path, {}) or {}
        if "armed" not in s:
            s["armed"] = True
        return s

    def _load_hs(self) -> dict[str, Any]:
        hs = load_json(self.handoff_state_path, {}) or {}
        hs.setdefault("schema", 1)
        hs.setdefault("status", "idle")
        hs.setdefault("attempts", 0)
        return hs

    def _write_hs(self, hs: dict[str, Any]) -> None:
        hs["updated_at"] = iso_utc()
        hs["updated_epoch"] = time.time()
        atomic_write_json(self.handoff_state_path, hs)

    def _save_internal(self, s: dict[str, Any]) -> None:
        atomic_write_json(self.internal_path, s)

    def _mark_state_change(self, internal: dict[str, Any], new_state: str, reasons: list[str], total: Decimal | None) -> None:
        prev = internal.get("ui_state", "unknown")
        if prev != new_state:
            internal["ui_state"] = new_state
            internal["ui_state_since"] = iso_utc()
            self.event("state_change", prev=prev, new=new_state, reasons=reasons,
                       balance=(_d(total) if total is not None else None))

    # ---------------- rendering ----------------
    def _burn_summary(self, burn: dict[str, Any], currency: str) -> str:
        if not burn.get("enough_data"):
            return f"样本累积中（至少需 {self.mon.get('rate_min_span_minutes', 2)} 分钟；当前样本 {burn.get('samples', 0)} 个），暂不能估算续航"
        rate = Decimal(burn["burn_per_minute"])
        parts = [
            f"近 {burn['elapsed_minutes']:.2f} 分钟（{burn['samples']} 个样本）消耗 {currency} {burn['burned']}，"
            f"速率 {currency} {rate.quantize(Decimal('0.0001'))}/min",
        ]
        if burn.get("runway_minutes") is not None:
            parts.append(f"预计续航约 {burn['runway_minutes']:.1f} 分钟")
        else:
            parts.append("余额未下降，暂无耗尽预计")
        return "；".join(parts)

    def _status_doc(self, state: str, message: str, balance: dict[str, Any], burn: dict[str, Any], hs: dict[str, Any], internal: dict[str, Any]) -> dict[str, Any]:
        return {
            "schema": 1,
            "updated_at": iso_utc(),
            "updated_cst": iso_cst(),
            "monitor_pid": os.getpid(),
            "state": state,
            "message": message,
            "armed": bool(internal.get("armed", True)),
            "balance": balance,
            "burn": burn,
            "thresholds": {
                "currency": self.mon.get("currency", "CNY"),
                "warn_balance": self.mon.get("warn_balance"),
                "handoff_balance": self.mon.get("handoff_balance"),
                "warn_runway_minutes": self.mon.get("warn_runway_minutes"),
                "handoff_runway_minutes": self.mon.get("handoff_runway_minutes"),
                "rearm_balance": self.mon.get("rearm_balance"),
                "poll_interval_seconds": self.mon.get("poll_interval_seconds"),
            },
            "handoff": {
                k: hs.get(k) for k in (
                    "status", "run_id", "attempts", "reason", "stage", "run_dir",
                    "archive_path", "archive_sha256", "archive_bytes", "file_count",
                    "model", "agy_path", "conversation_id", "exit_code",
                    "worker_pid", "antigravity_pid", "started_at", "finished_at", "error",
                ) if hs.get(k) is not None
            },
            "last_alert": internal.get("last_alert"),
        }

    def _write_status_md(self, status_doc: dict[str, Any]) -> None:
        b = status_doc.get("balance") or {}
        h = status_doc.get("handoff") or {}
        lines = [
            "# DSH Quota Relay — live status", "",
            f"- 更新时间：{status_doc.get('updated_cst')} (Asia/Shanghai)",
            f"- 状态：**{status_doc.get('state')}** — {status_doc.get('message')}",
            f"- 监控进程 PID：{status_doc.get('monitor_pid')}；armed：{status_doc.get('armed')}",
        ]
        if b.get("ok"):
            lines += [
                f"- DSH 余额：**{b.get('display_total')} {b.get('currency')}**（充值 {b.get('display_normal')} + 赠金 {b.get('display_bonus')}）",
                f"- 累计消费：{b.get('display_total_cost')} {b.get('currency')}；采样时间 {b.get('fetched_at')}",
            ]
        else:
            lines.append(f"- DSH 余额查询失败：{b.get('error')} {b.get('detail', '')}")
        lines.append(f"- 消耗与续航：{status_doc.get('message') if not b.get('ok') else self._burn_summary(status_doc.get('burn') or {}, self.mon.get('currency', 'CNY'))}")
        t = status_doc.get("thresholds") or {}
        lines += ["", "## 阈值", "",
                  f"- 预警：余额 ≤ {t.get('warn_balance')} {t.get('currency')}，或预计续航 ≤ {t.get('warn_runway_minutes')} 分钟",
                  f"- 交接：余额 ≤ {t.get('handoff_balance')} {t.get('currency')}，或预计续航 ≤ {t.get('handoff_runway_minutes')} 分钟",
                  f"- 重新武装：余额回升到 ≥ {t.get('rearm_balance')}；轮询间隔 {t.get('poll_interval_seconds')} s", "",
                  "## 交接", "",
                  f"- 状态：`{h.get('status', 'idle')}`；run_id：`{h.get('run_id', '-')}`；尝试：{h.get('attempts', 0)}"]
        if h.get("run_id"):
            lines += [
                f"- 交接书：`{(h.get('run_dir') or '')}/HANDOFF_TO_ANTIGRAVITY.md`",
                f"- 归档：`{h.get('archive_path') or '(打包中)'}`",
                f"- 模型：`{h.get('model') or '(待预检)'}`；对话：`{h.get('conversation_id') or '(运行结束后写入)'}`",
            ]
            if h.get("error"):
                lines.append(f"- 错误：{h.get('error')}")
        last = status_doc.get("last_alert")
        if last:
            lines.append(f"- 最近提醒：{last.get('at_cst')} {last.get('title')} -> {'OK' if last.get('ok') else 'FAIL'}")
        lines += ["", "查看：`python scripts/quota_guard/relay.py status`；审计：`events.jsonl` / `relay.log`。", ""]
        try:
            atomic_write_text(self.state_dir / "STATUS.md", "\n".join(lines))
        except OSError:
            pass

    # ---------------- worker launch ----------------
    def spawn_worker(self, reason: str, attempt: int, trigger_extra: dict[str, Any] | None = None) -> str:
        run_id = f"{datetime.now(CST).strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:6]}"
        run_dir = self.handoff_dir / run_id
        run_dir.mkdir(parents=True, exist_ok=True)
        agy = antigravity.resolve_agy(self.acfg)
        agy_summary = "未检查"
        if agy:
            usage = antigravity.get_usage(agy, timeout=35)
            if usage.get("ok"):
                choice = antigravity.select_model(self.acfg, usage)
                agy_summary = antigravity.quota_summary(usage["groups"])
                if choice:
                    agy_summary += f"；预选 {choice['model']}（最低剩余 {choice['min_remaining_fraction'] * 100:.1f}%）"
                else:
                    agy_summary += "；可用模型均低于额度下限"
            else:
                agy_summary = f"usage 查询失败: {usage.get('error')}"
        trigger = {
            "run_id": run_id,
            "created_at_utc": iso_utc(),
            "created_at_cst": iso_cst(),
            "reason": reason,
            "attempt": attempt,
            "workspace": str(self.workspace),
            "dsh_session_id": os.environ.get("DSH_SESSION_ID", ""),
            "dsh_session_archive_dir": os.environ.get("DSH_HOME", str(Path.home() / ".dsh")),
            "agy_path": agy or "",
            "antigravity_quota_summary": agy_summary,
        }
        if trigger_extra:
            trigger.update(trigger_extra)
        atomic_write_json(run_dir / "TRIGGER.json", trigger)
        hs = self._load_hs()
        hs.update({
            "run_id": run_id, "status": "starting", "stage": "spawn", "attempts": attempt,
            "reason": reason, "run_dir": str(run_dir), "started_at": iso_utc(),
            "error": None, "worker_pid": None, "model": None, "conversation_id": None,
        })
        self._write_hs(hs)
        log_path = run_dir / "worker.bootstrap.log"
        env = os.environ.copy()
        env["PYTHONUNBUFFERED"] = "1"
        env["PYTHONIOENCODING"] = "utf-8"
        with open(log_path, "ab") as logf:
            proc = subprocess.Popen(
                [sys.executable, "-u", str(self.script_dir / "worker.py"),
                 "--config", str(self.config_path), "--run-id", run_id, "--attempt", str(attempt)],
                cwd=str(self.workspace), stdin=subprocess.DEVNULL, stdout=logf, stderr=logf,
                creationflags=CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP, close_fds=True, env=env,
            )
        latest = self._load_hs()
        if latest.get("run_id") == run_id:
            latest["worker_pid"] = proc.pid
            self._write_hs(latest)
        self.event("handoff_spawned", run_id=run_id, attempt=attempt, worker_pid=proc.pid, reason=reason)
        self.log(f"HANDOFF worker spawned run_id={run_id} attempt={attempt} pid={proc.pid} reason={reason}")
        return run_id

    def force_handoff(self, reason: str = "manual operator trigger", trigger_extra: dict[str, Any] | None = None) -> dict[str, Any]:
        hs = self._load_hs()
        if hs.get("status") in ACTIVE_HANDOFF_STATES and is_pid_alive(hs.get("worker_pid")):
            return {"ok": False, "detail": "handoff already active", "handoff": hs}
        internal = self._load_internal()
        internal["armed"] = False
        self._save_internal(internal)
        attempt = _attempts_of(hs) + 1
        run_id = self.spawn_worker(reason, attempt, trigger_extra=trigger_extra)
        return {"ok": True, "run_id": run_id}

    # ---------------- one poll ----------------
    def poll_once(self, override_balance: dict[str, Any] | None = None) -> dict[str, Any]:
        now = utc_now()
        now_epoch = now.timestamp()
        currency = str(self.mon.get("currency", "CNY"))
        internal = self._load_internal()
        hs = self._load_hs()
        prev_status = load_json(self.status_path, {}) or {}
        snap = override_balance if override_balance is not None else fetch_dsh_balance(timeout=float(self.mon.get("http_timeout_seconds", 15)))
        samples = read_jsonl(self.samples_path)
        balance_info: dict[str, Any] = {"ok": False, "fetched_at": snap.get("fetched_at")}
        total: Decimal | None = None
        burn: dict[str, Any] = {"enough_data": False, "samples": 0}
        reasons: list[str] = []
        state = "unknown"
        message = ""

        if snap.get("ok"):
            try:
                normal, bonus, total = wallet_total(snap, currency)
            except Exception:
                balance_info = {"ok": False, "error": "protocol", "detail": "wallet parse"}
                snap = {"ok": False, "error": "protocol", "detail": "wallet parse", "fetched_at": iso_utc()}
        if snap.get("ok") and total is not None:
            normal, bonus, total_unused = wallet_total(snap, currency)
            cost = "0"
            for c in snap.get("total_costs") or []:
                if c.get("currency") == currency:
                    cost = c.get("amount", "0")
            sample = {"ts": now_epoch, "iso": iso_utc(now), "balance": _d(total), "normal": _d(normal), "bonus": _d(bonus)}
            samples.append(sample)
            append_jsonl(self.samples_path, sample)
            horizon = max(float(self.mon.get("rate_window_minutes", 30)) * 6, 120.0) * 60.0
            pruned = [s for s in samples if float(s.get("ts", 0)) >= now_epoch - horizon]
            if len(pruned) != len(samples):
                samples = pruned
                try:
                    rewrite_jsonl(self.samples_path, samples)
                except OSError:
                    pass
            burn = compute_burn(samples, now_epoch, float(self.mon.get("rate_window_minutes", 30)), float(self.mon.get("rate_min_span_minutes", 2)))
            state, reasons, _ = evaluate_state(total, burn, self.mon)
            balance_info = {
                "ok": True, "fetched_at": snap.get("fetched_at"), "currency": currency,
                "normal": _d(normal), "bonus": _d(bonus), "total": _d(total),
                "display_total": f"{total:.2f}", "display_normal": f"{normal:.2f}", "display_bonus": f"{bonus:.2f}",
                "total_cost": str(cost), "display_total_cost": f"{Decimal(str(cost)):.2f}",
                "issuer": snap.get("issuer"),
            }
            message = self._burn_summary(burn, currency)
        else:
            err = snap.get("error", "unknown")
            detail = snap.get("detail", "")
            balance_info = {"ok": False, "fetched_at": snap.get("fetched_at"), "error": err, "detail": detail}
            state = "unknown"
            message = f"DSH 余额查询失败（{err}）；本轮不猜测余额、不触发交接"
            if err == "unauthorized":
                message = "DSH 登录凭据被平台拒绝（401/40003）；请重新登录 DSH。本轮不触发交接"

        self._mark_state_change(internal, state, reasons, total)

        # ---------------- alerts ----------------
        repeat_sec = float(self.mon.get("alert_repeat_minutes", 30)) * 60.0
        last_alert_epoch = float(internal.get("last_alert_epoch") or 0)
        should_alert = False
        alert_kind = ""
        if state == "unknown":
            if internal.get("last_alert_kind") != "unknown" or now_epoch - last_alert_epoch >= repeat_sec:
                should_alert, alert_kind = True, "unknown"
        elif state == "warn":
            if internal.get("last_alert_kind") != "warn" or now_epoch - last_alert_epoch >= repeat_sec:
                should_alert, alert_kind = True, "warn"
        elif state == "handoff":
            # Handoff start itself gets its own one-shot alert below when this process launches a worker.
            if internal.get("last_alert_kind") != "handoff" or now_epoch - last_alert_epoch >= repeat_sec:
                should_alert, alert_kind = True, "handoff"

        # ---------------- handoff decision ----------------
        active = hs.get("status") in ACTIVE_HANDOFF_STATES
        rearm_b = Decimal(str(self.mon.get("rearm_balance", float(self.mon.get("warn_balance", 0)) * 2)))
        h_enabled = bool(self.hcfg.get("enabled", True))
        just_spawned_run: str | None = None
        if total is not None:
            if not internal.get("armed", True):
                if hs.get("status") == "completed" and total >= rearm_b:
                    internal["armed"] = True
                    internal["last_alert_kind"] = None
                    hs = {"schema": 1, "status": "idle", "attempts": 0, "updated_at": iso_utc(), "rearmed_at": iso_utc(), "previous_run_id": hs.get("run_id")}
                    self._write_hs(hs)
                    self.event("rearmed", balance=_d(total), rearm_balance=_d(rearm_b))
                    active = False
                elif hs.get("status") == "failed" and now_epoch >= float(hs.get("retry_after_epoch") or 0):
                    max_attempts = int(self.hcfg.get("max_attempts", 2))
                    if _attempts_of(hs) < max_attempts and h_enabled:
                        if state == "handoff" or total <= Decimal(str(self.mon.get("handoff_balance", 0))):
                            just_spawned_run = self.spawn_worker(
                                f"retry after failed handoff attempt {_attempts_of(hs)}: {hs.get('error') or 'unknown'}",
                                _attempts_of(hs) + 1,
                                trigger_extra=self._trigger_extra(balance_info, burn, state, reasons, currency),
                            )
                            active = True
            else:
                if state == "handoff" and h_enabled and not active:
                    internal["armed"] = False
                    just_spawned_run = self.spawn_worker(
                        self._reason_text(balance_info, burn, reasons, currency),
                        _attempts_of(hs) + 1 if hs.get("status") == "failed" else 1,
                        trigger_extra=self._trigger_extra(balance_info, burn, state, reasons, currency),
                    )
                    active = True

        if should_alert and not just_spawned_run:
            if alert_kind == "handoff" and not h_enabled:
                pass
            else:
                title, msg = self._alert_text(state if alert_kind != "handoff" else "warn", balance_info, burn, reasons, currency)
                res = self.notify("quota_alert", title, msg)
                internal["last_alert_epoch"] = now_epoch
                internal["last_alert_kind"] = alert_kind
                internal["last_alert"] = {"at_utc": iso_utc(), "at_cst": iso_cst(), "title": title, "ok": res.get("ok"), "result": res}
                balance_text = balance_info.get("display_total", "?")
                self.log(f"ALERT {alert_kind} {title} balance={balance_text} -> {'OK' if res.get('ok') else 'FAIL'}")

        if just_spawned_run:
            title = "DSH额度触线：交接已启动"
            msg = (
                f"DSH 余额 {balance_info.get('display_total')} {currency}（充值 {balance_info.get('display_normal')} + 赠金 {balance_info.get('display_bonus')}）。\n"
                f"触发原因：{', '.join(reasons)}。\n{self._burn_summary(burn, currency)}。\n"
                f"已启动后台任务 {just_spawned_run}：全量打包 {self.cfg['task']['root']} 并交给 Antigravity。\n"
                f"交接书与归档路径见 {self.state_dir / 'STATUS.md'}；任务完成后会再发邮件。"
            )
            res = self.notify("quota_handoff", title, msg)
            internal["last_alert_epoch"] = now_epoch
            internal["last_alert_kind"] = "handoff"
            internal["last_alert"] = {"at_utc": iso_utc(), "at_cst": iso_cst(), "title": title, "ok": res.get("ok"), "result": res}
            self.log(f"HANDOFF triggered run_id={just_spawned_run} reasons={reasons} -> alert {'OK' if res.get('ok') else 'FAIL'}")

        # refresh handoff state written by worker
        hs = self._load_hs()
        # stale worker watchdog
        if hs.get("status") in ACTIVE_HANDOFF_STATES and hs.get("worker_pid") and not is_pid_alive(hs.get("worker_pid")):
            age = now_epoch - float(hs.get("updated_epoch") or 0)
            if age > 20:
                self.event("worker_lost", run_id=hs.get("run_id"), status=hs.get("status"), age=round(age, 1))
                hs.update({"status": "failed", "stage": "worker_lost", "error": "worker process exited without final state",
                           "finished_at": iso_utc(), "retry_after_epoch": now_epoch + 15})
                self._write_hs(hs)
                self.log(f"HANDOFF worker lost run_id={hs.get('run_id')} status -> failed")
        else:
            hs = self._load_hs()

        status_doc = self._status_doc(state, message, balance_info, burn, hs, internal)
        self._save_internal(internal)
        atomic_write_json(self.status_path, status_doc)
        self._write_status_md(status_doc)
        if total is not None:
            self.log(f"poll state={state} total={balance_info.get('display_total')} {currency} reasons={','.join(reasons) or '-'} "
                     f"burn={'%.4f/min' % float(burn['burn_per_minute']) if burn.get('enough_data') else 'n/a'} "
                     f"eta={burn.get('runway_minutes')} handoff={hs.get('status')}")
        else:
            self.log(f"poll state=unknown error={balance_info.get('error')} handoff={hs.get('status')}")
        return status_doc

    def _reason_text(self, balance_info: dict[str, Any], burn: dict[str, Any], reasons: list[str], currency: str) -> str:
        total = Decimal(balance_info.get("total", "0")) if balance_info.get("ok") else Decimal("0")
        parts = []
        if "balance<=handoff" in reasons:
            parts.append(f"DSH 余额 {total:.4f} {currency} ≤ 交接线 {self.mon.get('handoff_balance')} {currency}")
        if "balance_depleted" in reasons:
            parts.append("DSH 余额已耗尽")
        if "runway<=handoff" in reasons:
            parts.append(f"按近 {burn.get('elapsed_minutes', 0):.1f} 分钟消耗速率预计续航 {burn.get('runway_minutes')} 分钟 ≤ 交接线 {self.mon.get('handoff_runway_minutes')} 分钟")
        if not parts:
            parts.append("满足交接条件: " + ", ".join(reasons))
        return "；".join(parts) + f"；{self._burn_summary(burn, currency)}"

    def _trigger_extra(self, balance_info: dict[str, Any], burn: dict[str, Any], state: str, reasons: list[str], currency: str) -> dict[str, Any]:
        return {
            "balance_display": balance_info.get("display_total"),
            "balance_exact": balance_info.get("total"),
            "normal": balance_info.get("normal"),
            "bonus": balance_info.get("bonus"),
            "currency": currency,
            "total_cost": balance_info.get("total_cost"),
            "burn": burn,
            "burn_summary": self._burn_summary(burn, currency),
            "state": state,
            "reasons": reasons,
            "thresholds": {
                "warn_balance": self.mon.get("warn_balance"), "handoff_balance": self.mon.get("handoff_balance"),
                "warn_runway_minutes": self.mon.get("warn_runway_minutes"), "handoff_runway_minutes": self.mon.get("handoff_runway_minutes"),
            },
        }

    def _alert_text(self, state: str, balance_info: dict[str, Any], burn: dict[str, Any], reasons: list[str], currency: str) -> tuple[str, str]:
        if not balance_info.get("ok"):
            title = "DSH余额查询失败"
            msg = (
                f"额度守护无法读取 DSH 余额：{balance_info.get('error')} {balance_info.get('detail', '')}。\n"
                f"本轮未触发交接（不会把未知余额当成 0）。守护继续轮询；若为 unauthorized，请在 DSH 设置重新登录。\n"
                f"状态文件：{self.status_path}"
            )
            return title, msg
        total = Decimal(balance_info["total"])
        warn_b = self.mon.get("warn_balance")
        hand_b = self.mon.get("handoff_balance")
        if state == "handoff":
            title = f"DSH余额触线 {total:.2f}{currency}"
        else:
            title = f"DSH余额预警 {total:.2f}{currency}"
        msg = (
            f"DSH 当前可用余额：{balance_info['display_total']} {currency}（充值 {balance_info['display_normal']} + 赠金 {balance_info['display_bonus']}；累计消费 {balance_info['display_total_cost']} {currency}）。\n"
            f"预警线 {warn_b} {currency} / 续航 {self.mon.get('warn_runway_minutes')} 分钟；交接线 {hand_b} {currency} / 续航 {self.mon.get('handoff_runway_minutes')} 分钟。\n"
            f"触发/命中原因：{', '.join(reasons) or '预警观察中'}。\n"
            f"消耗与续航：{self._burn_summary(burn, currency)}。\n"
            f"交接自动机制：{'已启用，触线即全量打包并交 Antigravity' if self.hcfg.get('enabled', True) else '当前关闭'}。\n"
            f"实时状态：{self.state_dir / 'STATUS.md'}"
        )
        return title, msg
