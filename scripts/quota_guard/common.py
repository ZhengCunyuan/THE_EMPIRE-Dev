"""Shared primitives for the quota relay. Standard library only."""
from __future__ import annotations

import ctypes
import json
import os
import sys
import time
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

CST = timezone(timedelta(hours=8))


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_utc(dt: datetime | None = None) -> str:
    return (dt or utc_now()).astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def iso_cst(dt: datetime | None = None) -> str:
    return (dt or utc_now()).astimezone(CST).isoformat(timespec="seconds")


def new_id(prefix: str = "run") -> str:
    return f"{prefix}-{datetime.now(CST).strftime('%Y%m%d-%H%M%S')}-{uuid.uuid4().hex[:6]}"


def load_json(path: str | os.PathLike[str], default: Any = None) -> Any:
    try:
        with open(path, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except FileNotFoundError:
        return default
    except (OSError, ValueError):
        return default


def atomic_write_text(path: str | os.PathLike[str], text: str) -> None:
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(f".{p.name}.{os.getpid()}.{uuid.uuid4().hex[:6]}.tmp")
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(text)
        fh.flush()
        os.fsync(fh.fileno())
    last: Exception | None = None
    for _ in range(8):
        try:
            os.replace(tmp, p)
            return
        except PermissionError as exc:  # a reader holds the destination briefly
            last = exc
            time.sleep(0.05)
    try:
        os.unlink(tmp)
    except OSError:
        pass
    raise last or OSError(f"cannot replace {p}")


def atomic_write_json(path: str | os.PathLike[str], obj: Any) -> None:
    atomic_write_text(path, json.dumps(obj, ensure_ascii=False, indent=2) + "\n")


def append_jsonl(path: str | os.PathLike[str], obj: dict[str, Any]) -> None:
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "a", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")
        fh.flush()


def read_jsonl(path: str | os.PathLike[str]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    try:
        with open(path, "r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                try:
                    item = json.loads(line)
                except ValueError:
                    continue
                if isinstance(item, dict):
                    out.append(item)
    except FileNotFoundError:
        pass
    return out


def rewrite_jsonl(path: str | os.PathLike[str], rows: list[dict[str, Any]]) -> None:
    text = "".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n" for r in rows)
    atomic_write_text(path, text)


def is_pid_alive(pid: int | None) -> bool:
    if not pid or pid <= 0:
        return False
    if os.name == "nt":
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        STILL_ACTIVE = 259
        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        handle = k32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, int(pid))
        if not handle:
            return False
        try:
            code = ctypes.c_ulong(0)
            if not k32.GetExitCodeProcess(handle, ctypes.byref(code)):
                return False
            return code.value == STILL_ACTIVE
        finally:
            k32.CloseHandle(handle)
    try:
        os.kill(int(pid), 0)
        return True
    except OSError:
        return False


class NamedMutex:
    """Single-instance guard for the polling daemon (Windows named mutex)."""

    def __init__(self, name: str = "THE_EMPIRE_DSH_QuotaRelay_v1") -> None:
        self.name = name
        self.handle = None
        self.already_exists = False
        if os.name == "nt":
            k32 = ctypes.WinDLL("kernel32", use_last_error=True)
            ctypes.set_last_error(0)
            self.handle = k32.CreateMutexW(None, False, "Local\\" + name)
            self.already_exists = ctypes.get_last_error() == 183

    def close(self) -> None:
        if self.handle and os.name == "nt":
            ctypes.windll.kernel32.CloseHandle(self.handle)
            self.handle = None


def redact(text: str, limit: int = 2000) -> str:
    """Keep diagnostics free of bearer tokens / auth codes."""
    import re
    s = text or ""
    s = re.sub(r"(?i)(x-dsh-auth-token|authorization|token|secret|password)(['\"]?\s*[:=]\s*['\"]?)[^\s'\",}]+", r"\1\2<redacted>", s)
    s = re.sub(r"\b[A-Za-z0-9_-]{40,}\b", "<redacted>", s)
    return s[:limit]
