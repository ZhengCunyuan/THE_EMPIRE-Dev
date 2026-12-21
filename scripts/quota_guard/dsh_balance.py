"""Read the live DSH prepaid balance from the signed-in DeepSeek Platform account.

Uses the same credential record and endpoint as @deepseek-ai/dsh-deepseek-account:
  credential record  deepseek-account-platform/default  (payload.token / payload.issuer)
  GET {issuer}/api/v0/users/get_user_summary  with x-dsh-auth-token
Only balance / cost fields are returned. The bearer token is never logged or stored.
"""
from __future__ import annotations

import json
import os
import re
import urllib.error
import urllib.request
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from .common import iso_utc

DECIMAL_RE = re.compile(r"^-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$", re.I)
DEFAULT_RECORD_KEY = "deepseek-account-platform/default"


class BalanceError(Exception):
    def __init__(self, code: str, detail: str = "") -> None:
        super().__init__(code)
        self.code = code
        self.detail = detail


def _unquote(value: str) -> str:
    v = value.strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in ("'", '"'):
        inner = v[1:-1]
        if v[0] == "'":
            return inner.replace("''", "'")
        try:
            return json.loads(v)
        except ValueError:
            return inner
    return v


def parse_simple_yaml(text: str) -> dict[str, Any]:
    """Small indentation-mapping parser for the DSH credentials document.

    The document is a tree of mappings with scalar leaves (version, kind, token,
    issuer, id, secret). Lists and anchors are rejected rather than guessed at.
    """
    if text.lstrip().startswith("{"):
        obj = json.loads(text)
        if not isinstance(obj, dict):
            raise ValueError("credentials root is not a mapping")
        return obj
    root: dict[str, Any] = {}
    stack: list[tuple[int, dict[str, Any]]] = [(-1, root)]
    for lineno, raw in enumerate(text.splitlines(), 1):
        if not raw.strip() or raw.lstrip().startswith("#") or raw.strip() == "---":
            continue
        expanded = raw.expandtabs(2)
        indent = len(expanded) - len(expanded.lstrip(" "))
        line = expanded.strip()
        if line.startswith("- "):
            raise ValueError(f"unsupported list at line {lineno}")
        if ":" not in line:
            raise ValueError(f"expected key: value at line {lineno}")
        key, val = line.split(":", 1)
        key = _unquote(key.strip())
        if not key:
            raise ValueError(f"empty key at line {lineno}")
        while stack and indent <= stack[-1][0]:
            stack.pop()
        if not stack:
            raise ValueError(f"bad indentation at line {lineno}")
        parent = stack[-1][1]
        val = val.strip()
        if val == "" or val.startswith("#"):
            child: dict[str, Any] = {}
            parent[key] = child
            stack.append((indent, child))
        else:
            if val[0] not in ("'", '"') and " #" in val:
                val = val.split(" #", 1)[0].rstrip()
            parent[key] = _unquote(val)
    return root


def read_account_grant(credentials_path: Path) -> tuple[str, str]:
    try:
        text = credentials_path.read_text(encoding="utf-8")
    except FileNotFoundError:
        raise BalanceError("credentials_missing", str(credentials_path))
    except OSError as exc:
        raise BalanceError("credentials_unreadable", str(exc))
    try:
        doc = parse_simple_yaml(text)
    except ValueError as exc:
        raise BalanceError("credentials_parse", str(exc))
    records = doc.get("records")
    if not isinstance(records, dict):
        raise BalanceError("credentials_parse", "records missing")
    candidates: list[dict[str, Any]] = []
    preferred = records.get(DEFAULT_RECORD_KEY)
    if isinstance(preferred, dict):
        candidates.append(preferred)
    for key in sorted(records):
        if key == DEFAULT_RECORD_KEY:
            continue
        if key.startswith("deepseek-account-platform/") and not key.endswith("/device"):
            rec = records[key]
            if isinstance(rec, dict):
                candidates.append(rec)
    for rec in candidates:
        payload = rec.get("payload")
        if rec.get("kind") != "grant" or not isinstance(payload, dict):
            continue
        token = payload.get("token")
        issuer = payload.get("issuer")
        if isinstance(token, str) and token and isinstance(issuer, str) and issuer.startswith("https://"):
            return token, issuer.rstrip("/")
    raise BalanceError("grant_missing", "signed-in DeepSeek grant not found")


def _wallet_list(value: Any) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    if value is None:
        return out
    if not isinstance(value, list):
        raise BalanceError("protocol", "wallet list is not an array")
    for w in value:
        if not isinstance(w, dict):
            raise BalanceError("protocol", "wallet is not an object")
        cur = w.get("currency")
        bal = w.get("balance")
        if cur not in ("CNY", "USD") or not isinstance(bal, str) or not DECIMAL_RE.match(bal):
            raise BalanceError("protocol", "wallet amount malformed")
        try:
            Decimal(bal)
        except InvalidOperation:
            raise BalanceError("protocol", "wallet amount malformed")
        item = {"currency": cur, "balance": bal}
        est = w.get("token_estimation")
        if isinstance(est, (str, int, float)):
            item["token_estimation"] = str(est)
        out.append(item)
    return out


def fetch_dsh_balance(
    credentials_path: str | os.PathLike[str] | None = None,
    timeout: float = 15.0,
    opener: Any = None,
) -> dict[str, Any]:
    """Return a JSON-safe balance snapshot, or {"ok": False, "error": code}."""
    if credentials_path is None:
        home = Path(os.environ.get("DSH_HOME") or (Path.home() / ".dsh"))
        credentials_path = home / ".credentials.yaml"
    cred = Path(credentials_path)
    try:
        token, issuer = read_account_grant(cred)
        url = issuer + "/api/v0/users/get_user_summary"
        headers = {
            "x-dsh-auth-token": token,
            "x-client-bundle-id": "",
            "x-client-locale": "zh_CN",
            "x-client-platform": "desktop-win",
            "x-client-version": "dsh",
            "accept": "application/json",
            "user-agent": "DeepSeek-Harness/desktop quota-guard",
        }
        req = urllib.request.Request(url, headers=headers, method="GET")
        do_open = opener or urllib.request.urlopen
        try:
            resp = do_open(req, timeout=timeout)
        except urllib.error.HTTPError as exc:
            code = "unauthorized" if exc.code == 401 else f"http_{exc.code}"
            raise BalanceError(code)
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            reason = getattr(exc, "reason", exc)
            raise BalanceError("network", type(reason).__name__ if isinstance(reason, BaseException) else str(reason)[:80])
        try:
            raw = resp.read(65537)
        finally:
            close = getattr(resp, "close", None)
            if close:
                close()
        if len(raw) > 65536:
            raise BalanceError("protocol", "response exceeds 64 KiB")
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            raise BalanceError("protocol", "response is not JSON")
        if not isinstance(payload, dict):
            raise BalanceError("protocol", "response root is not an object")
        if payload.get("code") == 40003:
            raise BalanceError("unauthorized")
        if payload.get("code") != 0:
            raise BalanceError("protocol", f"envelope code {payload.get('code')!r}")
        data = payload.get("data")
        if not isinstance(data, dict) or data.get("biz_code") != 0:
            raise BalanceError("protocol", f"business code {data.get('biz_code') if isinstance(data, dict) else 'missing'!r}")
        biz = data.get("biz_data")
        if not isinstance(biz, dict):
            raise BalanceError("protocol", "biz_data missing")
        normal = _wallet_list(biz.get("normal_wallets"))
        bonus = _wallet_list(biz.get("bonus_wallets"))
        costs: list[dict[str, str]] = []
        if isinstance(biz.get("total_costs"), list):
            for c in biz["total_costs"]:
                if isinstance(c, dict) and isinstance(c.get("currency"), str) and isinstance(c.get("amount"), str) and DECIMAL_RE.match(c["amount"]):
                    costs.append({"currency": c["currency"], "amount": c["amount"]})
        return {
            "ok": True,
            "fetched_at": iso_utc(),
            "issuer": issuer,
            "normal_wallets": normal,
            "bonus_wallets": bonus,
            "total_costs": costs,
        }
    except BalanceError as exc:
        return {"ok": False, "fetched_at": iso_utc(), "error": exc.code, "detail": exc.detail[:160]}
    except Exception as exc:  # never let a credential or parser surprise escape
        return {"ok": False, "fetched_at": iso_utc(), "error": "internal", "detail": type(exc).__name__}


def wallet_total(snapshot: dict[str, Any], currency: str = "CNY") -> tuple[Decimal, Decimal, Decimal]:
    """Return (normal, bonus, total) for one currency from a successful snapshot."""
    def pick(rows: list[dict[str, str]]) -> Decimal:
        total = Decimal("0")
        seen = False
        for row in rows:
            if row["currency"] == currency:
                total += Decimal(row["balance"])
                seen = True
        if not seen and rows:  # wallets exist, just not in this currency
            return Decimal("0")
        return total
    normal = pick(snapshot.get("normal_wallets") or [])
    bonus = pick(snapshot.get("bonus_wallets") or [])
    return normal, bonus, normal + bonus
