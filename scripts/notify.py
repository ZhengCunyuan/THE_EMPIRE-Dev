#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""通过 QQ 邮箱 SMTP 发送项目状态通知。

用法:
    python scripts/notify.py <event> <title> [message]

event:
    test        配置验证
    blocked     项目受阻
    permission  请求权限
    done        项目完成
    quota_alert DSH 余额预警（quota_guard 自动发送）
    quota_handoff DSH 触线交接 / Antigravity 接管回执（quota_guard 自动发送）

配置来自环境变量或项目根 .env:
    NOTIFY_QQ_USER   发件 QQ 邮箱
    NOTIFY_QQ_AUTH   QQ 邮箱 SMTP 授权码（16 位）
    NOTIFY_MAIL_TO   收件邮箱，缺省为 NOTIFY_QQ_USER
    NOTIFY_PROJECT   项目名，缺省为项目根目录名
"""

import json
import os
import smtplib
import socket
import ssl
import subprocess
import sys
import time
from datetime import datetime
from email.message import EmailMessage
from email.utils import formataddr, formatdate
from pathlib import Path

SMTP_HOST = "smtp.qq.com"
SMTP_PORT = 465
SMTP_TIMEOUT = 15
RETRIES = 3
DEDUPE_SECONDS = 300

EVENT_LABEL = {
    "test": "配置验证",
    "blocked": "项目受阻",
    "permission": "需要请求权限",
    "done": "项目完成",
    "quota_alert": "DSH 额度预警",
    "quota_handoff": "DSH → Antigravity 交接",
}

ROOT = Path(__file__).resolve().parent.parent
STATE_FILE = ROOT / ".notify.state"
LOG_FILE = ROOT / ".notify.log"


def load_env() -> None:
    env_file = ROOT / ".env"
    if not env_file.is_file():
        return
    for raw in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = val


def git_info() -> dict:
    info = {}
    try:
        for key, args in (
            ("branch", ["git", "rev-parse", "--abbrev-ref", "HEAD"]),
            ("commit", ["git", "rev-parse", "--short", "HEAD"]),
        ):
            out = subprocess.run(args, cwd=str(ROOT), capture_output=True, text=True, timeout=3)
            info[key] = out.stdout.strip() if out.returncode == 0 else ""
        st = subprocess.run(
            ["git", "status", "--porcelain"],
            cwd=str(ROOT), capture_output=True, text=True, timeout=3,
        )
        info["dirty"] = sum(1 for x in st.stdout.splitlines() if x.strip()) if st.returncode == 0 else 0
    except Exception:
        return {}
    return info


def build_body(label: str, title: str, message: str, project: str, git: dict) -> str:
    lines = [
        f"项目：{project}",
        f"事件：{label}",
        f"标题：{title}",
        f"时间：{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"主机：{socket.gethostname()}",
        f"目录：{ROOT}",
    ]
    if git:
        lines.append(
            f"分支：{git.get('branch') or '-'}  提交：{git.get('commit') or '-'}  未提交文件：{git.get('dirty', 0)}"
        )
    lines += ["", "详情：", message.strip() if message.strip() else "（无）"]
    return "\n".join(lines)


def dedupe_ok(event: str, title: str) -> bool:
    if event == "test":
        return True
    try:
        state = json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except Exception:
        state = {}
    last = float(state.get(f"{event}|{title}", 0))
    return (time.time() - last) >= DEDUPE_SECONDS


def mark_sent(event: str, title: str) -> None:
    if event == "test":
        return
    try:
        state = json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except Exception:
        state = {}
    now = time.time()
    state = {k: v for k, v in state.items() if now - float(v) < 86400}
    state[f"{event}|{title}"] = now
    try:
        STATE_FILE.write_text(json.dumps(state), encoding="utf-8")
    except Exception:
        pass


def send_once(user: str, auth: str, to: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["From"] = formataddr(("项目通知", user))
    msg["To"] = to
    msg["Subject"] = subject
    msg["Date"] = formatdate(localtime=True)
    msg.set_content(body, charset="utf-8")
    ctx = ssl.create_default_context()
    with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=SMTP_TIMEOUT, context=ctx) as server:
        server.login(user, auth)
        server.send_message(msg)


def write_log(event: str, title: str, ok: bool, detail: str) -> None:
    try:
        with LOG_FILE.open("a", encoding="utf-8") as fh:
            fh.write(
                f"{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\t{event}\t{title}\t"
                f"{'OK' if ok else 'FAIL'}\t{detail}\n"
            )
    except Exception:
        pass


def main() -> int:
    load_env()
    if len(sys.argv) < 3:
        print(__doc__.strip() if __doc__ else "usage: notify.py <event> <title> [message]", file=sys.stderr)
        return 2
    event = sys.argv[1].strip().lower()
    title = sys.argv[2].strip()
    message = " ".join(sys.argv[3:]) if len(sys.argv) > 3 else ""
    label = EVENT_LABEL.get(event)
    if not label:
        print(f"未知事件类型: {event}（可用: {', '.join(EVENT_LABEL)}）", file=sys.stderr)
        return 2
    user = os.environ.get("NOTIFY_QQ_USER", "").strip()
    auth = os.environ.get("NOTIFY_QQ_AUTH", "").strip()
    to = os.environ.get("NOTIFY_MAIL_TO", "").strip() or user
    project = os.environ.get("NOTIFY_PROJECT", "").strip() or ROOT.name
    missing = [k for k, v in (("NOTIFY_QQ_USER", user), ("NOTIFY_QQ_AUTH", auth)) if not v]
    if missing:
        print(f"缺少配置: {', '.join(missing)}（写入 {ROOT / '.env'}）", file=sys.stderr)
        return 2
    if not dedupe_ok(event, title):
        print(f"SKIP: {event} 事件「{title}」{DEDUPE_SECONDS} 秒内已发送过")
        return 0
    subject = f"[{project}][{label}] {title}"
    body = build_body(label, title, message, project, git_info())
    last_err = ""
    for attempt in range(1, RETRIES + 1):
        try:
            send_once(user, auth, to, subject, body)
            mark_sent(event, title)
            write_log(event, title, True, to)
            print(f"OK: 邮件已发送至 {to}（第 {attempt} 次尝试）")
            return 0
        except Exception as exc:
            last_err = repr(exc)
            print(f"发送失败（第 {attempt}/{RETRIES} 次）: {exc}", file=sys.stderr)
            if attempt < RETRIES:
                time.sleep(2 * attempt)
    write_log(event, title, False, last_err)
    print(f"FAIL: {last_err}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
