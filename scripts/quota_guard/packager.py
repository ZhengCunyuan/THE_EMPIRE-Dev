"""Build the complete handoff archive for the active video-production task.

The archive mirrors workspace-relative paths and contains:
  * the whole V2_150s task worktree (sources, renders, reviews, logs, deliverables)
  * project docs, production context, repo sources, build scripts, review records
  * active DSH session transcripts for this task
  * _handoff/ brief, active-work report, manifest with per-file SHA-256, restore notes

Large read-only V1 reference media stays at its original absolute path and is not
duplicated; the brief and manifest call that out explicitly.
"""
from __future__ import annotations

import fnmatch
import hashlib
import json
import os
import time
import zipfile
from datetime import datetime
from pathlib import Path, PurePosixPath
from typing import Any, Callable

from .common import CST, atomic_write_json, atomic_write_text, iso_cst, iso_utc, utc_now

CHUNK = 4 * 1024 * 1024
TEXT_EXTS = {
    ".md", ".txt", ".json", ".jsonl", ".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx",
    ".css", ".html", ".htm", ".yml", ".yaml", ".toml", ".ini", ".cfg", ".bat", ".cmd",
    ".ps1", ".sh", ".c", ".h", ".cpp", ".hpp", ".xml", ".csv", ".glsl", ".frag", ".vert",
}
STORE_EXTS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".tif", ".tiff", ".mp4", ".mov",
    ".mkv", ".webm", ".wav", ".mp3", ".ogg", ".flac", ".aac", ".m4a", ".zip", ".7z",
    ".gz", ".zst", ".woff", ".woff2", ".ttf", ".otf", ".exe", ".dll", ".so", ".bin",
    ".blend", ".blend1", ".glb", ".gltf", ".fbx", ".obj", ".exr", ".hdr", ".psd",
}
SKIP_SUFFIXES = (".tmp", ".part", ".partial", ".pyc", ".swp")
SKIP_NAMES = {".env", ".DS_Store", "Thumbs.db", "desktop.ini"}


def _human_bytes(n: float) -> str:
    for unit in ("B", "KiB", "MiB", "GiB", "TiB"):
        if abs(n) < 1024 or unit == "TiB":
            return f"{n:.1f} {unit}"
        n /= 1024.0
    return f"{n:.1f} TiB"


def _is_reparse(path: Path) -> bool:
    try:
        if path.is_symlink():
            return True
        isj = getattr(os.path, "isjunction", None)
        return bool(isj and isj(path))
    except OSError:
        return True


def _excluded(rel: str, name: str, cfg: dict[str, Any]) -> bool:
    parts = PurePosixPath(rel).parts
    if any(p in ("__pycache__", ".git") for p in parts):
        return True
    if rel.startswith("production/quota_guard/") or rel.startswith("_dsh_sessions/") or rel.startswith("_handoff/"):
        return True
    if name in SKIP_NAMES or name.lower().endswith(SKIP_SUFFIXES) or name.startswith("~$") or name.startswith(".~"):
        return True
    if ".tmp." in name and name.endswith(".tmp"):
        return True
    for pat in cfg.get("exclude_globs") or []:
        if fnmatch.fnmatch(rel, pat) or fnmatch.fnmatch(name, pat):
            return True
    return False


def _sha256_file(path: Path, chunk: int = CHUNK) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while True:
            b = fh.read(chunk)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def verify_archive(archive_path: str | os.PathLike[str]) -> dict[str, Any]:
    """SHA-256 of the whole archive + ZIP CRC pass over every member."""
    p = Path(archive_path)
    started = time.time()
    h = hashlib.sha256()
    size = 0
    with open(p, "rb") as fh:
        while True:
            b = fh.read(CHUNK)
            if not b:
                break
            h.update(b)
            size += len(b)
    with zipfile.ZipFile(p, "r") as zf:
        bad = zf.testzip()
        count = len(zf.infolist())
    return {
        "archive_sha256": h.hexdigest(),
        "archive_bytes": size,
        "zip_members": count,
        "crc_ok": bad is None,
        "crc_bad_member": bad,
        "verify_seconds": round(time.time() - started, 2),
    }


def _project_sessions(workspace: Path, cfg: dict[str, Any]) -> tuple[list[tuple[Path, str]], list[dict[str, Any]]]:
    """Pick this workspace's DSH v4 transcripts modified since task.session_start."""
    task = cfg.get("task") or {}
    start_raw = task.get("session_since")
    try:
        start = datetime.fromisoformat(start_raw).timestamp() if start_raw else 0.0
    except ValueError:
        start = 0.0
    home = Path(os.environ.get("DSH_HOME") or (Path.home() / ".dsh"))
    root = home / "sessions"
    if not root.is_dir():
        return [], []
    current = os.environ.get("DSH_SESSION_ID", "")
    proj: Path | None = None
    if current:
        for d in root.iterdir():
            if d.is_dir() and (d / current).is_dir():
                proj = d
                break
    if proj is None:
        best_m = -1.0
        for d in root.iterdir():
            if not d.is_dir():
                continue
            try:
                m = max((x.stat().st_mtime for x in d.iterdir() if x.is_dir()), default=0.0)
            except OSError:
                continue
            if m > best_m:
                best_m, proj = m, d
    if proj is None:
        return [], []
    entries: list[tuple[Path, str]] = []
    index: list[dict[str, Any]] = []
    for sd in sorted(proj.iterdir(), key=lambda x: x.name):
        if not sd.is_dir():
            continue
        f = sd / "session.v4.jsonl.zstd"
        try:
            st = f.stat()
        except OSError:
            continue
        if not (sd.name == current or st.st_mtime >= start):
            continue
        arc = f"_dsh_sessions/{sd.name}/session.v4.jsonl.zstd"
        entries.append((f, arc))
        index.append({
            "session_id": sd.name,
            "mtime": iso_cst(datetime.fromtimestamp(st.st_mtime, CST)),
            "mtime_epoch": st.st_mtime,
            "bytes": st.st_size,
            "archive_path": arc,
            "is_root": sd.name == current,
        })
    index.sort(key=lambda x: (-int(x["is_root"]), -x["mtime_epoch"]))
    return entries, index


def _recent_files(task_root_abs: Path, workspace: Path, limit: int = 40) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for root, dirs, files in os.walk(task_root_abs, followlinks=False):
        dirs[:] = [d for d in dirs if not _is_reparse(Path(root) / d)]
        for name in files:
            p = Path(root) / name
            try:
                st = p.stat()
            except OSError:
                continue
            rows.append({"path": p.relative_to(workspace).as_posix(), "mtime": st.st_mtime, "size": st.st_size})
    rows.sort(key=lambda r: r["mtime"], reverse=True)
    return rows[:limit]


def _render(template: str, values: dict[str, Any]) -> str:
    out = template
    for k, v in values.items():
        out = out.replace(f"@@{k}@@", str(v))
    return out


def build_handoff(
    workspace: str | os.PathLike[str],
    cfg: dict[str, Any],
    trigger: dict[str, Any],
    run_dir: str | os.PathLike[str],
    progress: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    started = time.time()
    ws = Path(workspace).resolve()
    rd = Path(run_dir).resolve()
    rd.mkdir(parents=True, exist_ok=True)
    task = cfg["task"]
    hcfg = cfg["handoff"]
    mon = cfg["monitor"]
    run_id = trigger["run_id"]
    task_root_rel = task["root"].strip("/")
    task_root_abs = ws / task_root_rel
    if not task_root_abs.is_dir():
        raise FileNotFoundError(f"task root missing: {task_root_abs}")
    now = utc_now()

    def progress_note(stage: str, **kw: Any) -> None:
        if progress:
            try:
                progress({"stage": stage, **kw})
            except Exception:
                pass

    progress_note("scanning", task_root=task_root_rel)
    sources: dict[str, Path] = {}

    def add_file(src: Path, arc: str | None = None) -> None:
        if not src.is_file() or _is_reparse(src):
            return
        rel = arc or src.relative_to(ws).as_posix()
        if _excluded(rel, src.name, hcfg):
            return
        sources[rel] = src

    def add_dir(rel_dir: str) -> None:
        base = ws / rel_dir
        if not base.is_dir():
            return
        for root, dirs, files in os.walk(base, followlinks=False):
            rp = Path(root)
            dirs[:] = sorted(d for d in dirs if not _is_reparse(rp / d) and not _excluded((rp / d).relative_to(ws).as_posix() + "/x", d, hcfg))
            for name in sorted(files):
                add_file(rp / name)

    add_dir(task_root_rel)
    for rel_dir in hcfg.get("include_dirs") or []:
        add_dir(str(rel_dir).strip("/"))
    for rel_file in hcfg.get("include_files") or []:
        add_file(ws / str(rel_file).strip("/"))

    sessions: list[tuple[Path, str]] = []
    session_index: list[dict[str, Any]] = []
    if hcfg.get("include_sessions", True):
        sessions, session_index = _project_sessions(ws, cfg)

    # ---------- generated handoff documents ----------
    recent = _recent_files(task_root_abs, ws, int(hcfg.get("recent_files", 40)))
    recent_lines = [f"{iso_cst(datetime.fromtimestamp(r['mtime'], CST))}  {r['size']:>12,d}  {r['path']}" for r in recent]
    recent_text = "\n".join(recent_lines) or "(no files)"
    report = [
        f"# Active work report — {run_id}", "",
        f"- Generated: {iso_cst(now)}",
        f"- Task root: `{task_root_rel}`",
        f"- Files under task root in archive: see `_handoff/MANIFEST.json`",
        f"- Recently modified files (Top {len(recent)}; newest first):", "",
        "| Modified (CST) | Bytes | Path |", "|---|---:|---|",
    ]
    for r in recent:
        report.append(f"| {iso_cst(datetime.fromtimestamp(r['mtime'], CST))} | {r['size']:,} | `{r['path']}` |")
    report += ["", "Timestamps are from the packaging pass. Re-stat before editing; live files win.", ""]
    active_report = "\n".join(report)

    session_lines = ["# DSH session archive index", "",
                     "Each entry is a DSH v4 JSONL transcript compressed as zstd frames.", "",
                     "Decompress with Python 3.15+:", "",
                     "```python", "from compression import zstd", "from pathlib import Path",
                     "raw = zstd.decompress(Path('session.v4.jsonl.zstd').read_bytes())", "Path('session.v4.jsonl').write_bytes(raw)", "```", "",
                     "| Session | Modified (CST) | Size | Root | Archive path |", "|---|---|---:|---|---|"]
    for s in session_index:
        session_lines.append(f"| `{s['session_id']}` | {s['mtime']} | {s['bytes']:,} | {'yes' if s['is_root'] else ''} | `{s['archive_path']}` |")
    sessions_md = "\n".join(session_lines) + "\n"

    decision_path = task_root_abs / "DECISION_LOG.md"
    decision_tail = "(DECISION_LOG.md not found)"
    try:
        lines = [ln.rstrip() for ln in decision_path.read_text(encoding="utf-8", errors="replace").splitlines()]
        nonempty = [ln for ln in lines if ln.strip()]
        decision_tail = "\n".join(nonempty[-36:])
    except OSError:
        pass

    dsh_balance = trigger.get("balance_display") or "unknown"
    currency = trigger.get("currency") or mon.get("currency", "CNY")
    burn_summary = trigger.get("burn_summary") or "insufficient samples yet; see RESOURCE_USAGE.md"
    archive_name = f"THE_EMPIRE_{task.get('id', 'task')}_{run_id}.zip"
    archive_path = rd / archive_name
    agy_quota = trigger.get("antigravity_quota_summary") or "not checked at brief render time"
    warn_b = float(mon.get("warn_balance", 0))
    handoff_b = float(mon.get("handoff_balance", 0))

    # Values that do not depend on archive hash/size get rendered first; the brief is
    # finalized after zipping and written externally, with a copy stored in the ZIP.
    tpl_path = Path(__file__).resolve().parent / "templates" / "handoff.md.tpl"
    template = tpl_path.read_text(encoding="utf-8")
    values: dict[str, Any] = {
        "RUN_ID": run_id,
        "CREATED_CST": iso_cst(now),
        "TRIGGER_REASON": trigger.get("reason", "low DSH balance"),
        "DSH_BALANCE": dsh_balance,
        "DSH_CURRENCY": currency,
        "WARN_BALANCE": f"{warn_b:.2f} {currency}",
        "HANDOFF_BALANCE": f"{handoff_b:.2f} {currency}",
        "BURN_SUMMARY": burn_summary,
        "AGY_QUOTA": agy_quota,
        "ARCHIVE_PATH": str(archive_path),
        "ARCHIVE_SHA": "pending (see MANIFEST.json / HANDOFF_RECEIPT.json after sealing)",
        "FILE_COUNT": "pending",
        "SOURCE_BYTES": "pending",
        "SOURCE_GB": "pending",
        "PACKAGE_SECONDS": "pending",
        "WORKSPACE": str(ws),
        "TASK_NAME": task.get("name", task.get("id", "task")),
        "TASK_ROOT": task_root_rel,
        "DELIVERABLE": task.get("deliverable", ""),
        "AGY_PATH": trigger.get("agy_path", ""),
        "SESSION_COUNT": len(sessions),
        "SESSIONS_NOTE": ("归档见 `_dsh_sessions/`；索引见 `_handoff/SESSIONS_INDEX.md`" if sessions else "无可用会话归档（任务事实仍以落盘产物为准）"),
        "DECISION_TAIL": decision_tail,
        "RECENT_COUNT": len(recent),
        "RECENT_FILES": recent_text,
    }
    embedded_brief = _render(template, values)
    # files written into task logs before the directory scan are included in the snapshot
    log_dir = task_root_abs / "logs"
    try:
        log_dir.mkdir(parents=True, exist_ok=True)
        atomic_write_text(log_dir / f"HANDOFF_FROM_DSH_{run_id}.md", embedded_brief)
        add_file(log_dir / f"HANDOFF_FROM_DSH_{run_id}.md")
    except OSError:
        pass
    # rescan newly added snapshot in case the log file was just created (already added above)
    for comp in trigger.get("archive_components") or []:
        arc = str(comp["arcname"])
        raw = str(comp["text"]).encode("utf-8")
        comp["_bytes"] = raw

    restore = "\n".join([
        "# Restore / read order", "",
        f"Handoff `{run_id}` — created {iso_cst(now)}.", "",
        "1. Read `_handoff/HANDOFF_TO_ANTIGRAVITY.md` (also at archive root `HANDOFF_TO_ANTIGRAVITY.md`).",
        "2. The archive root mirrors the workspace root. Extract to an empty directory to restore the task snapshot;",
        "   do not extract over a live working tree without reviewing differences.",
        "3. Integrity: `_handoff/MANIFEST.json` carries size/SHA-256 for every archived payload member.",
        "4. Large read-only references (V1 renders, capital_opening_v2, GCP VM) stay on the source host at their",
        "   original absolute paths and are intentionally not duplicated in this archive.",
        "5. `_dsh_sessions/` holds compressed DSH transcripts for traceability; the production files are authoritative.", "",
    ])

    # ---------- zip ----------
    payload_entries: list[tuple[str, Path | None, bytes | None]] = []
    for arc, src in sorted(sources.items()):
        payload_entries.append((arc, src, None))
    for src, arc in sessions:
        payload_entries.append((arc, src, None))
    payload_entries += [
        ("HANDOFF_TO_ANTIGRAVITY.md", None, embedded_brief.encode("utf-8")),
        ("_handoff/HANDOFF_TO_ANTIGRAVITY.md", None, embedded_brief.encode("utf-8")),
        ("_handoff/ACTIVE_WORK_REPORT.md", None, active_report.encode("utf-8")),
        ("_handoff/SESSIONS_INDEX.md", None, sessions_md.encode("utf-8")),
        ("_handoff/RESTORE.md", None, restore.encode("utf-8")),
        ("_handoff/TRIGGER.json", None, (json.dumps(trigger, ensure_ascii=False, indent=2) + "\n").encode("utf-8")),
    ]
    # avoid duplicate arcs (generated docs win)
    dedup: dict[str, tuple[str, Path | None, bytes | None]] = {}
    for arc, src, raw in payload_entries:
        dedup[arc] = (arc, src, raw)
    payload_entries = [dedup[k] for k in sorted(dedup)]

    total_files = len(payload_entries)
    estimated_bytes = 0
    for arc, src, raw in payload_entries:
        if raw is not None:
            estimated_bytes += len(raw)
        elif src is not None:
            try:
                estimated_bytes += src.stat().st_size
            except OSError:
                pass

    manifest_entries: list[dict[str, Any]] = []
    excluded_notes: list[str] = []
    volatile: list[str] = []
    done_bytes = 0
    partial = archive_path.with_name(archive_path.name + ".partial")
    try:
        with zipfile.ZipFile(partial, "w", allowZip64=True) as zf:
            for idx, (arc, src, raw) in enumerate(payload_entries, 1):
                if raw is not None:
                    zi = zipfile.ZipInfo(arc, date_time=tuple(now.astimezone(CST).timetuple()[:6]))
                    zi.compress_type = zipfile.ZIP_DEFLATED
                    zi.external_attr = 0o644 << 16
                    zf.writestr(zi, raw, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
                    manifest_entries.append({
                        "path": arc, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
                        "source": "generated",
                    })
                    done_bytes += len(raw)
                    continue
                assert src is not None
                try:
                    st = src.stat()
                except OSError as exc:
                    excluded_notes.append(f"{arc}: vanished before archive ({type(exc).__name__})")
                    continue
                ext = src.suffix.lower()
                ctype = zipfile.ZIP_DEFLATED if ext in TEXT_EXTS else zipfile.ZIP_STORED
                try:
                    zi = zipfile.ZipInfo.from_file(src, arc)
                    zi.compress_type = ctype
                    h = hashlib.sha256()
                    nbytes = 0
                    with open(src, "rb") as fsrc, zf.open(zi, "w", force_zip64=True) as fdst:
                        while True:
                            chunk = fsrc.read(CHUNK)
                            if not chunk:
                                break
                            h.update(chunk)
                            fdst.write(chunk)
                            nbytes += len(chunk)
                    try:
                        st_after = src.stat()
                        changed = (st_after.st_size != st.st_size or st_after.st_mtime_ns != st.st_mtime_ns)
                    except OSError:
                        changed = True
                    if changed:
                        volatile.append(arc)
                    manifest_entries.append({
                        "path": arc, "bytes": nbytes, "sha256": h.hexdigest(),
                        "source": "dsh_session" if arc.startswith("_dsh_sessions/") else "workspace",
                        "mtime_ns": st.st_mtime_ns, "volatile": changed,
                    })
                    done_bytes += nbytes
                except OSError as exc:
                    excluded_notes.append(f"{arc}: read failed ({type(exc).__name__}: {exc})")
                if progress and (idx % 40 == 0 or idx == total_files):
                    progress_note("packaging", files_done=idx, files_total=total_files,
                                  bytes_done=done_bytes, bytes_total_estimate=estimated_bytes, current=arc)

            # manifest without circular archive hash, embedded in the archive
            manifest = {
                "schema": 1,
                "handoff_id": run_id,
                "created_at_utc": iso_utc(now),
                "task_root": task_root_rel,
                "workspace": str(ws),
                "archive_name": archive_name,
                "file_count": len(manifest_entries),
                "payload_bytes": sum(e["bytes"] for e in manifest_entries),
                "volatile_files": volatile,
                "excluded_notes": excluded_notes,
                "read_only_refs_outside_archive": [
                    str(ws / "production" / "final_film") + " (V1 subdirs other than V2_150s)",
                    str(ws / "production" / "capital_opening_v2"),
                    str(ws / "THE_EMPIRE_Web_V40") if (ws / "THE_EMPIRE_Web_V40").exists() else "(web snapshot not present in workspace)",
                ],
                "entries": manifest_entries,
            }
            mbytes = (json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
            zi = zipfile.ZipInfo("_handoff/MANIFEST.json", date_time=tuple(now.astimezone(CST).timetuple()[:6]))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            zf.writestr(zi, mbytes, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
        os.replace(partial, archive_path)
    except BaseException:
        try:
            if partial.exists():
                partial.unlink()
        except OSError:
            pass
        raise

    progress_note("verifying", archive_path=str(archive_path))
    verification = verify_archive(archive_path)
    if not verification["crc_ok"]:
        raise RuntimeError(f"archive CRC check failed at {verification['crc_bad_member']}")

    elapsed = round(time.time() - started, 1)
    values.update({
        "ARCHIVE_SHA": verification["archive_sha256"],
        "PACKAGE_SECONDS": elapsed,
        "FILE_COUNT": len(manifest_entries),
        "SOURCE_BYTES": f"{manifest['payload_bytes']:,}",
        "SOURCE_GB": f"{manifest['payload_bytes'] / (1024 ** 3):.2f}",
    })
    final_brief = _render(template, values)
    atomic_write_text(rd / "HANDOFF_TO_ANTIGRAVITY.md", final_brief)
    try:
        atomic_write_text(log_dir / f"HANDOFF_FROM_DSH_{run_id}.md", final_brief)
    except OSError:
        pass
    external = dict(manifest)
    external["archive"] = {
        "path": str(archive_path),
        "name": archive_name,
        "bytes": verification["archive_bytes"],
        "sha256": verification["archive_sha256"],
        "zip_members": verification["zip_members"],
        "crc_ok": verification["crc_ok"],
    }
    external["read_only_refs_outside_archive"] = manifest["read_only_refs_outside_archive"]
    external["archive_created_note"] = "generated brief inside zip predates final hash; the external HANDOFF_TO_ANTIGRAVITY.md is authoritative and carries the sealed hash."
    atomic_write_json(rd / "MANIFEST.json", external)
    info = {
        "run_id": run_id,
        "archive_path": str(archive_path),
        "archive_name": archive_name,
        "archive_sha256": verification["archive_sha256"],
        "archive_bytes": verification["archive_bytes"],
        "zip_members": verification["zip_members"],
        "file_count": len(manifest_entries),
        "payload_bytes": manifest["payload_bytes"],
        "volatile_files": volatile,
        "excluded_notes": excluded_notes,
        "sessions": len(sessions),
        "brief_path": str(rd / "HANDOFF_TO_ANTIGRAVITY.md"),
        "manifest_path": str(rd / "MANIFEST.json"),
        "duration_seconds": elapsed,
        "verify_seconds": verification["verify_seconds"],
    }
    atomic_write_json(rd / "PACKAGE_INFO.json", info)
    return info
