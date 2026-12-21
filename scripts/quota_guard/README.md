# DSH 额度守护 → Antigravity 全任务交接

给视频制作任务加的真实运行机制：后台轮询 DSH（DeepSeek Harness）账户可用余额，低于预警线发邮件；触到交接线（余额或预计续航）时把当前任务全量打包成带 SHA-256 清单的 ZIP，并自动通过本机 Antigravity CLI（`agy -p`）把整个任务交给 Antigravity 继续制作。纯 Python 3.15 标准库，无第三方依赖。

## 当前配置（`config.json`）

| 项 | 值 | 说明 |
|---|---|---|
| 余额来源 | `%DSH_HOME%/.credentials.yaml` → 记录 `deepseek-account-platform/default` → `GET https://platform.deepseek.com/api/v0/users/get_user_summary` | 与 DSH 设置页相同的官方钱包接口；只读取余额/累计消费，token 不落盘、不打印 |
| 计费币种 | CNY | 充值钱包 `normal_wallets` + 赠金钱包 `bonus_wallets` 合计 |
| 轮询 | 20 s | `monitor.poll_interval_seconds` |
| 预警线 | 余额 ≤ **20.00 CNY**，或近 30 分钟样本推算续航 ≤ **30 分钟** | 发 `quota_alert` 邮件，每 30 分钟最多重复一次 |
| 交接线 | 余额 ≤ **10.00 CNY**，或预计续航 ≤ **15 分钟** | 立即全量打包并派发 Antigravity，同一轮耗尽周期只自动触发一次 |
| 重新武装 | 余额回升 ≥ **40.00 CNY** 且上次交接已完成 | 下次再触线可再次自动交接 |
| 交接对象 | `gemini-4-neon-high` → `gemini-4-hydrogen-high` → `gemini-4-neon-xhigh` → `claude-sonnet-5-5-high` → `claude-opus-5-5-high` | 派发前跑 `agy usage --output-format json`，要求所属额度组 weekly 与 5h 桶都 ≥ **15%** 剩余；全部不足则不发并告警重试 |
| 任务范围 | `production/final_film/V2_150s` 全量 + 项目文档/代码/脚本/上下文 + 本次生产期 DSH 会话归档 | V1 大素材、`production/capital_opening_v2` 留在本机只读原路径，不重复塞进归档 |
| 自动启动 | Windows 计划任务 `THE_EMPIRE_DSH_QuotaRelay`（当前用户，登录时启动，无最高权限） | `install_autostart.ps1` 注册；`start_watchdog.ps1` / `stop_watchdog.ps1` 管理 |

### 续航估算

每次成功轮询把 `{ts, balance, normal, bonus}` 追加到 `production/quota_guard/state/samples.jsonl`。`compute_burn()` 取最近 30 分钟样本；余额上升视为充值并开启新一段；样本跨度至少 2 分钟才计算 `burn_per_minute = (首余额 − 末余额) / 分钟`，`runway_minutes = 当前余额 / 速率`。样本不足时只按绝对余额线判断，不瞎猜。

### 状态机

`normal`（余额与续航都高于预警线）→ `warn`（命中预警，只提醒）→ `handoff`（命中交接线：后台 worker 启动）。余额接口失败进入 `unknown`：不发交接、不把失败当 0，单独发“DSH余额查询失败”邮件（401/40003 会提示重新登录 DSH）。交接 worker 失败时按 `max_attempts=2`、间隔 30 秒自动重试；成功后 `armed=false`，直到余额回升到 40 CNY 才重新武装。

## 文件

| 文件 | 作用 |
|---|---|
| `relay.py` | CLI：`watch` / `once` / `status` / `check` / `handoff-now` / `verify-zip` |
| `engine.py` | 轮询、消耗/续航、阈值状态机、邮件、worker 拉起、stale worker 检测 |
| `dsh_balance.py` | 读取 DSH 登录 grant、调用 Platform 钱包接口、解析简单 YAML、Decimal 合计 |
| `antigravity.py` | `agy usage --output-format json` 预检、按模型分组的额度选择 |
| `packager.py` | 全量快照 ZIP（流式写、逐文件 SHA-256、ZIP CRC 校验、归档 SHA-256、manifest） |
| `worker.py` | 独立后台交接进程：打包 → 预检 → `agy -p` 派发 → 回执/邮件/状态 |
| `templates/handoff.md.tpl` | 给 Antigravity 的交接书模板（任务权威、开工必读、实时决策尾部、最近文件、执行方式、归档校验） |
| `config.json` | 唯一配置入口（阈值、范围、模型、路径） |
| `run_watchdog.bat` / `start_watchdog.ps1` / `stop_watchdog.ps1` / `install_autostart.ps1` | 启动、停止、登录自启 |
| `README.md` | 本文件 |

运行期产物：

- `production/quota_guard/state/`：`status.json`、`STATUS.md`（人看）、`relay_state.json`、`samples.jsonl`、`events.jsonl`、`relay.log`、`handoff_state.json`、`watchdog.pid`。
- `production/quota_guard/handoff/<run-id>/`：`THE_EMPIRE_THE_EMPIRE_V2_150s_<run-id>.zip`、`MANIFEST.json`、`PACKAGE_INFO.json`、`HANDOFF_TO_ANTIGRAVITY.md`、`TRIGGER.json`、`worker.log`、`DISPATCH.json`、`takeover_prompt.txt`、`antigravity_stdout.json`、`antigravity_stderr.log`、`antigravity_result.json`、`ANTIGRAVITY_RESPONSE.md`、`RUN_RESULT.json`。
- 交接书同时写入 `production/final_film/V2_150s/logs/HANDOFF_FROM_DSH_<run-id>.md`，并作为归档根 `HANDOFF_TO_ANTIGRAVITY.md` 与 `_handoff/HANDOFF_TO_ANTIGRAVITY.md` 保存。

## 日常命令（在仓库根执行）

```powershell
python scripts/quota_guard/relay.py check          # 只读：实时余额 + 阈值判断 + Antigravity 额度，不写状态
python scripts/quota_guard/relay.py status         # 看守护/余额/消耗速率/续航/交接进度
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\quota_guard\install_autostart.ps1   # 注册登录计划任务（幂等）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\quota_guard\start_watchdog.ps1      # 启动（幂等；已注册则 Start-ScheduledTask）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\quota_guard\stop_watchdog.ps1       # 停轮询，不杀正在进行的交接 worker
python scripts/quota_guard/relay.py once           # 只轮询一次（调试）
python scripts/quota_guard/relay.py handoff-now    # 手动立即全量打包并交给 Antigravity（不等待余额）
python scripts/quota_guard/relay.py verify-zip production\quota_guard\handoff\<run-id>\<archive>.zip
python -m unittest scripts.quota_guard.tests.test_relay -v
```

## 交接 ZIP 内容

归档根 = 工作区相对路径根，解压到空目录即可恢复任务快照：

1. `production/final_film/V2_150s/**` 全量（包含各 owner 素材、脚本、评审、日志、交付目录）。
2. `src`、`include`、`server`、`frontend`、`trailer`、`build`、`scripts`；根文档 `README.md`、`PIPELINE.md`、`V37.md`、`V38.md`、`AGENTS.md`、`THE_EMPIRE_TRAILER_DRAFT_PLAN_V1.md`、`THE_EMPIRE_ASTRA_PRODUCTION_SYSTEM_REPORT.md`、构建/启动脚本、`.env.example`。
3. `production/{astra,coordination,prompts,qa,research,technical,orca,review}` 及 `production/final_film/{README.md,CURRENT_STATE_AND_HANDOFF.md,timeline.json}`。
4. `_dsh_sessions/<session-id>/session.v4.jsonl.zstd`：本次生产期（`task.session_since = 2026-12-17T00:00:00+08:00`）活跃的 DSH 会话原始帧流 + `_handoff/SESSIONS_INDEX.md`。用 Python 3.15：`from compression import zstd; zstd.decompress(Path(...).read_bytes())`。
5. `_handoff/`：`HANDOFF_TO_ANTIGRAVITY.md`、`ACTIVE_WORK_REPORT.md`（打包时最近修改 Top 40）、`SESSIONS_INDEX.md`、`RESTORE.md`、`TRIGGER.json`、`MANIFEST.json`（每个成员 size + SHA-256 + 源时间戳 + 是否读取时仍在变化）。归档根另有 `HANDOFF_TO_ANTIGRAVITY.md`。

`.env`、`production/quota_guard/**`、`__pycache__`、`.git`、临时后缀 `*.tmp/*.part/*.partial` 不入包；V1 只读大素材不重复入包，在交接书里按原绝对路径列出。归档先写 `*.partial`，ZIP 关闭后做整包 SHA-256 + 逐成员 CRC 校验，再原子改名；封存后外部 `HANDOFF_TO_ANTIGRAVITY.md` 与 `MANIFEST.json` 写入最终 SHA-256，ZIP 内保留的交接书是封存前版本（哈希写 pending），以 ZIP 外 `HANDOFF_TO_ANTIGRAVITY.md` 为准。

任务树在打包时仍在被 DSH teammate 写入/清理：扫描后到读取前被删除的临时文件（例如 `gameplay/raw60/*/frames` 中间帧）会记入 `PACKAGE_INFO.json.excluded_notes`，不进入归档；实读字节与哈希以 `MANIFEST.json.entries` 为准，读取时仍在变化的成员记入 `volatile_files`。本次实跑 `volatile_files=0`，`excluded_notes=1454` 全部是已由 teammate 清理的中间帧/预览/日志（`FileNotFoundError: vanished before archive`），不是读取失败。

## 派发与回执

worker 预检通过后以工作区为 cwd 启动：

```text
agy.exe -p "<接管提示，指向交接书>" --model <选中的模型> --output-format json --dangerously-skip-permissions
```

（`print_timeout` 为空 = 使用 agy 默认无限等待一轮完成。）提示要求 Antigravity：先读交接书与 `ACTIVE_WORK_REPORT.md`；在任务根 `logs/ANTIGRAVITY_TAKEOVER_<run-id>.md` 写接管回执；立即按 `DIRECTOR_GUIDELINES.md` 接管剩余制作，不等待 DSH、不只回复确认；完成或阻塞按项目约定用 `scripts/notify.py` 发邮件。进程运行中每 15 秒写心跳到 `handoff_state.json`；退出后解析 stdout JSON，保存完整回复与 usage，发“Antigravity已接管并完成本轮”或“Antigravity交接派发失败”邮件。

## 验证清单

```powershell
python -m py_compile scripts/quota_guard/*.py scripts/notify.py
python -m unittest scripts.quota_guard.tests.test_relay -v    # 9 tests: YAML/grant, burn/topup/insufficient/runway, AGY bucket selection, state machine, packager roundtrip
python scripts/quota_guard/relay.py check
python scripts/quota_guard/relay.py status
python scripts/quota_guard/relay.py verify-zip <sealed archive>  # crc_ok true + sha256 matches MANIFEST.json archive.sha256
Get-ScheduledTask -TaskName THE_EMPIRE_DSH_QuotaRelay | Select-Object TaskName,State
```

故障排查：

- `state=unknown error=unauthorized`：DSH 登录失效，在 DSH 设置里重新登录；守护不会误交接。
- 交接 `status=failed`：看 `handoff/<run-id>/worker.log` 与 `.notify.log`；`attempts < max_attempts` 时守护 30 秒后自动重新打包派发。
- 手动立刻交接：`python scripts/quota_guard/relay.py handoff-now --reason "..."`；已封存的旧归档不会自动删除，确认不需要后再手工清理 `production/quota_guard/handoff/`。
- 停守护：`stop_watchdog.ps1` 或创建 `production/quota_guard/state/STOP`；已启动的 worker/Antigravity 进程不会被 stop 脚本终止。
