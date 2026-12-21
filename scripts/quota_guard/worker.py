"""Detached handoff worker: package the whole task, preflight Antigravity, dispatch takeover."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import traceback
from pathlib import Path
from typing import Any

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
    from scripts.quota_guard import antigravity
    from scripts.quota_guard.common import atomic_write_json, atomic_write_text, iso_cst, iso_utc, load_json, utc_now
    from scripts.quota_guard.packager import build_handoff
else:
    from . import antigravity
    from .common import atomic_write_json, atomic_write_text, iso_cst, iso_utc, load_json, utc_now
    from .packager import build_handoff

CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0
CREATE_NEW_PROCESS_GROUP = 0x00000200 if os.name == "nt" else 0


class Worker:
    def __init__(self, config_path: str, run_id: str, attempt: int) -> None:
        self.config_path = Path(config_path).resolve()
        self.cfg = json.loads(self.config_path.read_text(encoding="utf-8"))
        self.workspace = Path(self.cfg["workspace"]).resolve()
        hcfg = self.cfg["handoff"]
        self.handoff_dir = (self.workspace / hcfg.get("handoff_dir", "production/quota_guard/handoff")).resolve()
        self.state_dir = (self.workspace / hcfg.get("state_dir", "production/quota_guard/state")).resolve()
        self.handoff_state_path = self.state_dir / "handoff_state.json"
        self.run_dir = self.handoff_dir / run_id
        self.run_dir.mkdir(parents=True, exist_ok=True)
        self.run_id = run_id
        self.attempt = int(attempt)
        self.trigger_path = self.run_dir / "TRIGGER.json"
        self.trigger = load_json(self.trigger_path, {}) or {}
        self.log_path = self.run_dir / "worker.log"
        self.notify_script = self.workspace / "scripts" / "notify.py"
        self.acfg = self.cfg.get("antigravity") or {}
        self._last_heartbeat = 0.0

    def log(self, message: str) -> None:
        line = f"{iso_cst()} [worker {self.run_id}] {message}"
        try:
            with open(self.log_path, "a", encoding="utf-8", newline="\n") as fh:
                fh.write(line + "\n")
        except OSError:
            pass
        try:
            print(line, flush=True)
        except Exception:
            pass

    def update(self, **fields: Any) -> dict[str, Any]:
        try:
            hs = load_json(self.handoff_state_path, {}) or {}
        except Exception:
            hs = {}
        current = hs.get("run_id")
        active_other = hs.get("status") in {"starting", "packaging", "verifying", "packaged", "preflight", "dispatching", "running"} and current not in (None, self.run_id)
        if active_other:
            self.log(f"state update ignored: newer run_id={current} owns state")
            return hs
        hs.update(fields)
        hs["schema"] = 1
        hs["run_id"] = self.run_id
        hs["attempts"] = self.attempt
        hs["updated_at"] = iso_utc()
        hs["updated_epoch"] = time.time()
        atomic_write_json(self.handoff_state_path, hs)
        try:
            atomic_write_json(self.run_dir / "handoff_state.json", hs)
        except OSError:
            pass
        return hs

    def notify(self, title: str, message: str) -> dict[str, Any]:
        result: dict[str, Any] = {"ok": False, "title": title}
        if not self.notify_script.is_file():
            result["detail"] = "notify.py missing"
            return result
        try:
            cp = subprocess.run(
                [sys.executable, str(self.notify_script), "quota_handoff", title, message],
                cwd=str(self.workspace), capture_output=True, timeout=75, creationflags=CREATE_NO_WINDOW,
                env={**os.environ, "PYTHONIOENCODING": "utf-8"},
            )
            out = (cp.stdout or b"").decode("utf-8", errors="replace").strip()
            err = (cp.stderr or b"").decode("utf-8", errors="replace").strip()
            result.update({"ok": cp.returncode == 0, "returncode": cp.returncode, "stdout": out[-600:], "stderr": err[-600:]})
        except subprocess.TimeoutExpired:
            result["detail"] = "notify timeout"
        except OSError as exc:
            result["detail"] = type(exc).__name__
        self.log(f"notify '{title}' -> {'OK' if result.get('ok') else 'FAIL'} {result.get('stdout') or result.get('stderr') or result.get('detail', '')}")
        return result

    def _takeover_prompt(self, info: dict[str, Any], model: str) -> str:
        brief = Path(info["brief_path"])
        archive = Path(info["archive_path"])
        task = self.cfg["task"]
        task_root = self.workspace / task["root"]
        receipt = task_root / "logs" / f"ANTIGRAVITY_TAKEOVER_{self.run_id}.md"
        return (
            "【DSH → Antigravity 全任务接管｜立即执行】\n"
            f"你是 Antigravity（模型 {model}）。DSH 账户额度已触发交接线，你从现在起接管「{task.get('name', task.get('id'))}」的全部剩余制作工作。\n"
            f"第一步：完整阅读交接书 {brief}（同时阅读同目录 ACTIVE_WORK_REPORT.md 与 MANIFEST.json 摘要）。\n"
            f"第二步：先写接管回执 {receipt}，记录接管时间、你读到的当前完成度、前 3 个实际动作。\n"
            "第三步：立即按交接书和任务根目录的 DIRECTOR_GUIDELINES.md（最高权威）继续实际制作，不要只回复确认，不要等 DSH，不要重新设计方案，不要退回任务。"
            "在原工作区继续；打包期间 DSH teammate 可能还有更新，先核对最新文件/日志并吸收已完成成果。"
            "最终交付物："
            f"{task.get('deliverable')}；完成评审、成片封装、接触表、QA、README，并如实记录所有真实调用到 RESOURCE_USAGE.md。\n"
            f"交接归档（完整快照，SHA-256 {info['archive_sha256']}）：{archive}\n"
            "只有在同一阻塞真实重试两次仍失败后才停止并记录阻塞；完成/阻塞按项目约定调用 python scripts/notify.py 发邮件。\n"
            "你的最终答复请用简洁结构化摘要：实际更新的文件、验证命令与真实结果、未完成或需人工的事项。"
        )

    def run(self) -> int:
        started = time.time()
        self.log(f"start attempt={self.attempt} pid={os.getpid()} config={self.config_path}")
        self.update(status="packaging", stage="scanning", worker_pid=os.getpid(), started_at=iso_utc(),
                    reason=self.trigger.get("reason"), run_dir=str(self.run_dir), error=None)

        def progress(p: dict[str, Any]) -> None:
            now = time.time()
            if now - self._last_heartbeat < 0.7 and p.get("stage") == "packaging":
                return
            self._last_heartbeat = now
            fields = {k: v for k, v in p.items() if k != "stage"}
            fields["stage"] = p.get("stage", "packaging")
            if p.get("stage") == "packaging":
                fields["status"] = "packaging"
            self.update(**fields)

        info = build_handoff(self.workspace, self.cfg, self.trigger, self.run_dir, progress=progress)
        self.log(f"packaged files={info['file_count']} bytes={info['payload_bytes']} archive_bytes={info['archive_bytes']} "
                 f"sha256={info['archive_sha256']} duration={info['duration_seconds']}s volatile={len(info['volatile_files'])}")
        self.update(status="packaged", stage="packaged", archive_path=info["archive_path"],
                    archive_sha256=info["archive_sha256"], archive_bytes=info["archive_bytes"],
                    file_count=info["file_count"], payload_bytes=info["payload_bytes"],
                    brief_path=info["brief_path"], manifest_path=info["manifest_path"],
                    package_seconds=info["duration_seconds"], volatile_files=info["volatile_files"][:50],
                    excluded_notes=info["excluded_notes"][:50], worker_pid=os.getpid())

        agy = antigravity.resolve_agy(self.acfg)
        if not agy:
            msg = "Antigravity CLI (agy) not found; archive is complete and ready for manual dispatch."
            self.update(status="failed", stage="preflight", error="agy_missing", finished_at=iso_utc(),
                        retry_after_epoch=time.time() + 60, worker_pid=os.getpid())
            self.notify("交接打包完成但未派发", f"{msg}\n归档：{info['archive_path']}\n交接书：{info['brief_path']}\nSHA-256：{info['archive_sha256']}")
            return 2

        self.update(status="preflight", stage="preflight", agy_path=agy, worker_pid=os.getpid())
        pf = antigravity.preflight(agy, self.acfg, timeout=50)
        if not pf.get("ok"):
            err = pf.get("error") or "preflight_failed"
            summary = ""
            if pf.get("usage", {}).get("ok"):
                summary = antigravity.quota_summary(pf["usage"]["groups"])
            self.log(f"preflight failed: {err} {summary}")
            self.update(status="failed", stage="preflight", error=f"preflight:{err}", finished_at=iso_utc(),
                        retry_after_epoch=time.time() + 120, antigravity_quota=summary, worker_pid=os.getpid())
            self.notify("交接归档完成，Antigravity预检未通过",
                        f"原因：{err}\nAntigravity 额度：{summary or '未知'}\n归档已完整封存：{info['archive_path']}\n"
                        f"SHA-256：{info['archive_sha256']}\n守护将按重试策略再次尝试；也可人工执行 agy -p 使用该交接书：{info['brief_path']}")
            return 3

        choice = pf["choice"]
        model = choice["model"]
        usage_summary = antigravity.quota_summary(pf["usage"]["groups"])
        self.log(f"preflight ok model={model} group={choice['quota_group']} min_remaining={choice['min_remaining_fraction']:.4f} usage=[{usage_summary}]")
        self.update(status="dispatching", stage="dispatching", model=model, agy_path=agy,
                    quota_group=choice["quota_group"], remote_min_remaining=choice["min_remaining_fraction"],
                    antigravity_quota=usage_summary, worker_pid=os.getpid())

        prompt = self._takeover_prompt(info, model)
        atomic_write_text(self.run_dir / "takeover_prompt.txt", prompt)
        argv = [agy, "-p", prompt, "--model", model, "--output-format", "json"]
        if self.acfg.get("dangerously_skip_permissions", True):
            argv.append("--dangerously-skip-permissions")
        pt = self.acfg.get("print_timeout")
        if pt not in (None, "", "default"):
            argv += ["--print-timeout", str(pt)]
        dispatch_doc = {
            "run_id": self.run_id, "model": model, "agy_path": agy, "cwd": str(self.workspace),
            "argv_flags": [a for a in argv[1:] if a != prompt], "prompt_file": str(self.run_dir / "takeover_prompt.txt"),
            "started_at": iso_utc(), "quota_group": choice["quota_group"],
            "remote_min_remaining": choice["min_remaining_fraction"],
        }
        stdout_path = self.run_dir / "antigravity_stdout.json"
        stderr_path = self.run_dir / "antigravity_stderr.log"
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        start_epoch = time.time()
        try:
            with open(stdout_path, "wb") as out_fh, open(stderr_path, "wb") as err_fh:
                proc = subprocess.Popen(
                    argv, cwd=str(self.workspace), stdin=subprocess.DEVNULL, stdout=out_fh, stderr=err_fh,
                    creationflags=CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP, close_fds=True, env=env,
                )
        except OSError as exc:
            self.update(status="failed", stage="dispatch_spawn", error=f"spawn:{type(exc).__name__}",
                        finished_at=iso_utc(), retry_after_epoch=time.time() + 30, worker_pid=os.getpid())
            self.notify("Antigravity交接派发失败", f"无法启动 agy：{type(exc).__name__}: {exc}\n归档保持完整：{info['archive_path']}")
            return 4
        dispatch_doc["pid"] = proc.pid
        atomic_write_json(self.run_dir / "DISPATCH.json", dispatch_doc)
        self.update(status="running", stage="running", antigravity_pid=proc.pid, model=model, agy_path=agy,
                    dispatch_started_at=iso_utc(), worker_pid=os.getpid())
        self.log(f"antigravity spawned pid={proc.pid} model={model}; waiting for takeover turn to finish")
        last_hb = time.time()
        while proc.poll() is None:
            time.sleep(2.0)
            if time.time() - last_hb >= 15.0:
                last_hb = time.time()
                self.update(status="running", stage="running", antigravity_pid=proc.pid,
                            elapsed_seconds=round(time.time() - start_epoch, 1), worker_pid=os.getpid())
        rc = proc.wait()
        elapsed = round(time.time() - start_epoch, 1)
        raw_out = stdout_path.read_text(encoding="utf-8", errors="replace").strip()
        result: dict[str, Any] | None = None
        try:
            obj = json.loads(raw_out)
            if isinstance(obj, dict):
                result = obj
        except ValueError:
            a, b = raw_out.find("{"), raw_out.rfind("}")
            if a >= 0 and b > a:
                try:
                    obj = json.loads(raw_out[a:b + 1])
                    if isinstance(obj, dict):
                        result = obj
                except ValueError:
                    pass
        meta: dict[str, Any] = {"run_id": self.run_id, "exit_code": rc, "elapsed_seconds": elapsed, "parsed": result is not None}
        ok = False
        if result is not None:
            resp = result.get("response")
            if isinstance(resp, str):
                atomic_write_text(self.run_dir / "ANTIGRAVITY_RESPONSE.md", resp)
            for k in ("status", "conversation_id", "duration_seconds", "num_turns", "usage"):
                if k in result:
                    meta[k] = result[k]
            ok = rc == 0 and str(result.get("status", "")).upper() == "SUCCESS"
            atomic_write_json(self.run_dir / "antigravity_result.json", result)
        else:
            err_tail = stderr_path.read_text(encoding="utf-8", errors="replace")[-1500:]
            meta["stderr_tail"] = err_tail
            self.log(f"could not parse agy stdout as JSON (exit {rc}); stderr tail: {err_tail[-500:]}")
        meta["finished_at"] = iso_utc()
        atomic_write_json(self.run_dir / "RUN_RESULT.json", meta)
        usage_obj = meta.get("usage") if isinstance(meta.get("usage"), dict) else {}
        usage_line = ""
        if usage_obj:
            usage_line = "；tokens in/out/thinking/total = " + "/".join(str(usage_obj.get(k, "?")) for k in ("input_tokens", "output_tokens", "thinking_tokens", "total_tokens"))
        if ok:
            self.update(status="completed", stage="completed", exit_code=rc, conversation_id=result.get("conversation_id"),
                        duration_seconds=meta.get("duration_seconds", elapsed), num_turns=result.get("num_turns"),
                        antigravity_usage=usage_obj, finished_at=iso_utc(), elapsed_seconds=elapsed,
                        response_path=str(self.run_dir / "ANTIGRAVITY_RESPONSE.md"),
                        result_path=str(self.run_dir / "antigravity_result.json"), error=None, worker_pid=os.getpid())
            self.log(f"antigravity completed exit={rc} elapsed={elapsed}s conversation={result.get('conversation_id')} turns={result.get('num_turns')} usage={usage_obj}")
            self.notify("Antigravity已接管并完成本轮",
                        f"DSH 额度触发的全任务交接已真实送达 Antigravity，本轮返回 SUCCESS。\n"
                        f"run_id：{self.run_id}；模型：{model}；对话：{result.get('conversation_id')}；耗时 {elapsed} s；轮数 {result.get('num_turns')}{usage_line}。\n"
                        f"交接归档：{info['archive_path']}（{info['file_count']} 文件，{info['archive_bytes']:,} 字节，SHA-256 {info['archive_sha256']}）。\n"
                        f"接管回执/回复：{self.run_dir / 'ANTIGRAVITY_RESPONSE.md'}\n"
                        f"后续 DSH 不再作为主执行者；Antigravity 的最终摘要见上述回复。")
            return 0
        else:
            self.update(status="failed", stage="antigravity_exit", exit_code=rc, error=f"agy exit {rc} status={meta.get('status')}",
                        finished_at=iso_utc(), retry_after_epoch=time.time() + 30, elapsed_seconds=elapsed,
                        conversation_id=meta.get("conversation_id"), stderr_tail=meta.get("stderr_tail", "")[:800], worker_pid=os.getpid())
            self.log(f"antigravity failed exit={rc} elapsed={elapsed}s status={meta.get('status')}")
            self.notify("Antigravity交接派发失败",
                        f"agy 退出码 {rc}，status={meta.get('status')}，耗时 {elapsed} s。\n"
                        f"已完整封存的归档仍在：{info['archive_path']}（SHA-256 {info['archive_sha256']}）。\n"
                        f"交接书：{info['brief_path']}；stderr 尾部：{(meta.get('stderr_tail') or '')[-500:]}")
            return 5


def main() -> int:
    ap = argparse.ArgumentParser(description="DSH quota guard handoff worker")
    ap.add_argument("--config", required=True)
    ap.add_argument("--run-id", required=True)
    ap.add_argument("--attempt", type=int, default=1)
    args = ap.parse_args()
    w = Worker(args.config, args.run_id, args.attempt)
    try:
        return w.run()
    except BaseException as exc:
        tb = traceback.format_exc()
        w.log(f"FATAL {type(exc).__name__}: {exc}\n{tb}")
        try:
            w.update(status="failed", stage="exception", error=f"{type(exc).__name__}: {exc}"[:500],
                     finished_at=iso_utc(), retry_after_epoch=time.time() + 30, worker_pid=os.getpid())
            w.notify("交接Worker异常", f"后台 handoff worker 异常：{type(exc).__name__}: {exc}\n日志：{w.run_dir / 'worker.log'}\n"
                                     f"若已生成归档，可在交接目录查看；守护会在额度仍低时按重试策略重试。")
        except Exception:
            pass
        return 1


if __name__ == "__main__":
    sys.exit(main())
