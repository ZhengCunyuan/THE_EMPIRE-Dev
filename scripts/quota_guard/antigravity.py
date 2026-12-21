"""Antigravity CLI preflight and model selection."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0


def resolve_agy(cfg: dict[str, Any]) -> str | None:
    candidates = [
        cfg.get("agy_path"),
        os.environ.get("AGY_PATH"),
        str(Path(os.environ.get("LOCALAPPDATA", "")) / "agy" / "bin" / "agy.exe"),
        shutil.which("agy"),
    ]
    for c in candidates:
        if c and Path(c).is_file():
            return str(c)
    for c in candidates:
        if c and shutil.which(c):
            return shutil.which(c)
    return None


def parse_usage_payload(payload: Any) -> list[dict[str, Any]]:
    groups_out: list[dict[str, Any]] = []
    if not isinstance(payload, dict):
        return groups_out
    cmd = payload.get("command")
    data = cmd.get("data") if isinstance(cmd, dict) else None
    groups = data.get("groups") if isinstance(data, dict) else None
    if not isinstance(groups, list):
        return groups_out
    for g in groups:
        if not isinstance(g, dict):
            continue
        buckets = []
        for b in g.get("buckets") or []:
            if not isinstance(b, dict):
                continue
            frac = b.get("remaining_fraction")
            if isinstance(frac, (int, float)) and not isinstance(frac, bool):
                buckets.append({
                    "id": str(b.get("id", "")),
                    "name": str(b.get("name", "")),
                    "window": str(b.get("window", "")),
                    "remaining_fraction": max(0.0, min(1.0, float(frac))),
                    "reset_time": b.get("reset_time"),
                })
        groups_out.append({"name": str(g.get("name", "")), "buckets": buckets})
    return groups_out


def get_usage(agy_path: str, timeout: float = 45.0) -> dict[str, Any]:
    """Run `agy usage --output-format json`; stderr noise is discarded."""
    try:
        cp = subprocess.run(
            [agy_path, "usage", "--output-format", "json"],
            capture_output=True, timeout=timeout, creationflags=CREATE_NO_WINDOW,
        )
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "usage_timeout"}
    except OSError as exc:
        return {"ok": False, "error": f"usage_spawn:{type(exc).__name__}"}
    out = cp.stdout.decode("utf-8", errors="replace").strip()
    if cp.returncode != 0:
        return {"ok": False, "error": f"usage_exit_{cp.returncode}"}
    payload = None
    try:
        payload = json.loads(out)
    except ValueError:
        start, end = out.find("{"), out.rfind("}")
        if start >= 0 and end > start:
            try:
                payload = json.loads(out[start:end + 1])
            except ValueError:
                payload = None
    if not isinstance(payload, dict) or payload.get("status") not in (None, "SUCCESS"):
        return {"ok": False, "error": "usage_unparseable"}
    groups = parse_usage_payload(payload)
    if not groups:
        return {"ok": False, "error": "usage_no_groups"}
    return {"ok": True, "status": payload.get("status"), "groups": groups, "checked_at_epoch": __import__("time").time()}


def _group_for_model(groups: list[dict[str, Any]], model: str) -> dict[str, Any] | None:
    m = model.lower()
    if m.startswith("gemini"):
        keys = ("gemini",)
    elif m.startswith("claude") or m.startswith("gpt"):
        keys = ("claude", "gpt")
    else:
        keys = (m.split("-")[0],)
    for g in groups:
        name = g.get("name", "").lower()
        if any(k in name for k in keys):
            return g
    return None


def select_model(cfg: dict[str, Any], usage: dict[str, Any]) -> dict[str, Any] | None:
    """Return the first candidate whose weekly AND five-hour buckets clear the floor."""
    if not usage.get("ok"):
        return None
    floor = float(cfg.get("min_remaining_fraction", 0.15))
    groups = usage.get("groups") or []
    for model in cfg.get("model_candidates") or []:
        g = _group_for_model(groups, model)
        if not g or not g.get("buckets"):
            continue
        buckets = g["buckets"]
        relevant = [b for b in buckets if b.get("window") in ("weekly", "5h")]
        if not relevant:
            relevant = buckets
        low = min(relevant, key=lambda b: b["remaining_fraction"])
        if low["remaining_fraction"] >= floor:
            return {
                "model": model,
                "quota_group": g.get("name"),
                "min_remaining_fraction": round(low["remaining_fraction"], 6),
                "binding_bucket": low.get("name") or low.get("id"),
            }
    return None


def preflight(agy_path: str, cfg: dict[str, Any], timeout: float = 45.0) -> dict[str, Any]:
    usage = get_usage(agy_path, timeout=timeout)
    if not usage.get("ok"):
        return {"ok": False, "error": usage.get("error"), "usage": usage}
    choice = select_model(cfg, usage)
    if not choice:
        return {"ok": False, "error": "antigravity_quota_below_floor", "usage": usage}
    return {"ok": True, "choice": choice, "usage": usage, "agy_path": agy_path}


def quota_summary(groups: list[dict[str, Any]]) -> str:
    parts: list[str] = []
    for g in groups:
        nums = ", ".join(f"{b.get('window') or b.get('id')}={b['remaining_fraction'] * 100:.1f}%" for b in g.get("buckets", []))
        parts.append(f"{g.get('name')}: {nums}")
    return "; ".join(parts)
