# DSH → Antigravity 全任务交接书

- 交接单号：`@@RUN_ID@@`
- 生成时间：@@CREATED_CST@@（Asia/Shanghai）
- 触发原因：@@TRIGGER_REASON@@
- DSH 账户余额：**@@DSH_BALANCE@@ @@DSH_CURRENCY@@**（充值钱包 + 赠金钱包合计；预警线 @@WARN_BALANCE@@，交接线 @@HANDOFF_BALANCE@@）
- 消耗与续航：@@BURN_SUMMARY@@
- Antigravity 额度预检：@@AGY_QUOTA@@
- 打包耗时：@@PACKAGE_SECONDS@@ s；归档：`@@ARCHIVE_PATH@@`
- 归档 SHA-256：`@@ARCHIVE_SHA@@`
- 归档文件数：@@FILE_COUNT@@；原始字节数：@@SOURCE_BYTES@@（@@SOURCE_GB@@ GiB）
- 工作目录：`@@WORKSPACE@@`
- DSH 会话归档：@@SESSION_COUNT@@ 个；@@SESSIONS_NOTE@@

## 0. 立即接管

你是 **Antigravity**，从这一刻起接管 **@@TASK_NAME@@** 的全部剩余工作。DSH 的账户额度已经触发交接线，DSH 不再是主执行者；不要等待 DSH，不要把任务推回给 DSH，也不要只回复“已收到”。读完本文件后先写回执，然后立即开始实际制作。

任务根目录：`@@TASK_ROOT@@`
最终交付物：`@@DELIVERABLE@@`

本次交接不是新建概念、不是出方案、不是演示：是在已有真实工程、真实素材、真实评审记录上继续做完并交付成片。

## 1. 不可偏离的权威

1. `@@TASK_ROOT@@/DIRECTOR_GUIDELINES.md` 是最高权威。开工前从头读完；任何其它摘要、计划、旧文档与它冲突时，以它为准（用户新的直接指令除外）。
2. `@@TASK_ROOT@@/timeline_150.json` 是锁定时间线：**150.000 s = 3600 帧 @ 24 fps**，16 个场景，帧位以它为准。
3. 最终成片规格（与 DIRECTOR_GUIDELINES §1 一致）：1920×1080、24/1 fps CFR、3600 帧、150.000 s、H.264 High yuv420p bt709、AAC-LC 48 kHz stereo、faststart；音频 48 kHz stereo 24-bit、150.000 s、−16.0 LUFS-I、真峰值 ≤ −1 dBTP、无削波、冷收尾。交付最终 mp4、接触表、QA、README，保持 V1 原样不动。
4. 用户方向（DIRECTOR_GUIDELINES §0 全文）：多智能体评审与自主迭代；充分利用 Antigravity/Gemini 等大额度做重活；全片高写实 3D 一致观感；开场连续（巨构首都/赤道星环 → 英雄舰从画外高速入画 → 行星与星环灾难性爆炸 → 导弹命中 → 屏占比爆炸 → 余烬/黑场）；`LET'S START THE WAR` 后接真实游戏点击 Start 的星门跃迁；实机镜头更近、英雄舰高速穿多镜；胜利/支配结算特效增强；新增 `RULE THE GALAXY!` 统一银河大场景；音乐更低铜管交响、少电子。不要降低要求、不要砍场景。
5. 资源纪律：真实调用才记入 `RESOURCE_USAGE.md`（时间、资源/账号/模型、提示词或任务、token/额度、结果、产物、采纳与否）；不得编造。不要在没有操作员批准时新增现金支出或购买付费升级；优先使用现有额度/免费额度。所有决定、评审证据、失败尝试如实落盘；保留 fallback 与 provenance。
6. 原始游戏 `src/`、`include/`、`server/`、`frontend/`、`build/`、`archive/`、`trailer/` 和原资产只读；捕获期改动只在 `gameplay/capture_build/`。V1 产物只读、不覆盖。不伪造游戏事件/HUD/代码；脚本化 staging 必须写进 `gameplay/shots_manifest.md`。不用外部版权素材、EVE logo/地名/原像素、水印、旁白。
7. 用户此刻在休息：不要发聊天打扰。完成时按项目约定 `python scripts/notify.py done "<10字内摘要>" "<产出清单+验证命令与输出摘要>"`；只有在同一阻塞真实重试两次仍失败后才 `blocked`。Antigravity 交接回执/进度照常写入任务日志文件。

## 2. 开工必读（按此顺序）

1. 本交接书，以及同目录 `ACTIVE_WORK_REPORT.md`（打包时最近修改文件 Top 列表）。
2. `@@TASK_ROOT@@/DIRECTOR_GUIDELINES.md` 全文（约 387 行，含评审门 G0–G4、交付清单、资源规则、V1 教训与必须补齐项）。
3. `@@TASK_ROOT@@/timeline_150.json`、`DECISION_LOG.md`、`REVIEW_BOARD.md`、`RESOURCE_USAGE.md`。
4. `@@TASK_ROOT@@/reviews/` 中最新的评审报告，以及 `opening/README.md`、`galaxy/README.md`、`gameplay/README.md`、`graphics/README.md`、`audio/README.md`、`edit/README.md` 等各 owner 的最新状态。
5. `README.md`、`production/final_film/README.md`、`production/final_film/CURRENT_STATE_AND_HANDOFF.md`：了解仓库、V1 基线和只读参考。

如果某份摘要与磁盘上的新文件/新日志不一致，以磁盘最新证据为准。

## 3. 打包时状态快照

### 3.1 `DECISION_LOG.md` 尾部自动摘录

```text
@@DECISION_TAIL@@
```

### 3.2 任务根目录内最近修改的文件（自动扫描 Top @@RECENT_COUNT@@）

```text
@@RECENT_FILES@@
```

### 3.3 使用说明

- 上面的快照只用于定位。完整状态在 `DECISION_LOG.md`、`RESOURCE_USAGE.md`、`reviews/` 与各目录日志里。
- 打包期间 DSH 的其它 teammate 可能还在写文件；开始编辑前用最新 mtime、`DECISION_LOG.md` 和各 owner 日志核对，吸收比本快照更新的成果，不要回退已完成的工作。
- 交接包是完整任务工作树快照：`@@TASK_ROOT@@` 全量 + 项目文档/代码/脚本/评审上下文 + DSH 本任务会话归档。只读的 V1 大素材、`production/capital_opening_v2/`、GCP VM、桌面应用不在归档里；在本机原路径可直接访问。

## 4. 你的执行方式

1. **先写接管回执再开工**：`@@TASK_ROOT@@/logs/ANTIGRAVITY_TAKEOVER_@@RUN_ID@@.md`，记录接管时间、模型/会话、你读到的当前完成度、前 3 个实际动作。随后立刻执行，不要停在回执。
2. **接替 lead 的集成职责**：盘点各 owner 已交付/缺失项，继续自主迭代；重活优先由你（Antigravity 的 Gemini/Claude 模型、子代理、工具）承担，Gemini 桌面/豆包/GCP/本地 RTX 5060 等按现有环境与指南使用。用不同能力资源做独立评审（G1/G2/G3/G4），每轮评分与 P0/P1/P2 写进 `reviews/`，P0/P1 关闭后复评。每有真实调用就更新 `RESOURCE_USAGE.md`。
3. **沿当前生产路线继续**：以 `DECISION_LOG.md` 最新决定为准（当前记录显示开场走 all-AI 连续链 A1→A4、A5 视评审决定；galaxy 走新 3D 六片六边形星图；游戏用真实 V40 capture；音轨以 Cold Steel Empire 为 bed 重定时并加管弦层）。如果最新日志已经推进得更远，从最新处继续，不重做已 PASS 的资产。
4. **补齐剩余项直至成片**：把各目录已落地素材按 `timeline_150.json` 组装；逐段检查帧数/时长/编码色彩/音频响度与真峰值/字幕字样/场景 cue；制作接触表；完成 G3 全片粗剪评审与 G4 最终技术 QA；输出到最终交付路径并写交付 README。
5. **如实报告**：你的最终答复用简短结构化摘要列出：实际完成/更新的文件、执行的验证命令与真实结果、仍需人工或外部阻塞的事项。不要声称没跑过的检查通过。

## 5. 目录地图与只读参照

- 任务根：`@@TASK_ROOT@@`（全量已写入归档）
  - `opening/` 开场 CG/route A 资产；`galaxy/` 六边形星图工程与渲染；`gameplay/` V40 真实采集与 capture build；`graphics/` 分屏/标题/结算 VFX；`audio/` 配乐、stems、评分与验证；`ai_video/` Gemini/豆包视频候选；`edit/` 时间线/封装/QA；`deliver/` 最终交付；`reviews/` 评审；`logs/` 日志；`docs/`、`refs/`、`scripts/`。
- 只读 V1：`@@WORKSPACE@@/production/final_film/` 其它子目录（成片、素材、脚本、reviews 历史；禁止覆盖）。
- 只读 V1 趋势参考素材：`production/capital_opening_v2/previz/proxy_R12/` 等（仅参考/按指南允许方式复用，原路径在本机）。
- 原始游戏仓库：`@@WORKSPACE@@/src`、`include`、`server`、`frontend`、`build`、`trailer`、`archive`；启动链见 `README.md`。
- 本机已装工具：Python 3.15、Node 24、FFmpeg/FFprobe、Blender、GCP CLI、Antigravity CLI `agy`（`C:/Users/35596/AppData/Local/agy/bin/agy.exe`，1.5.32）、Gemini 桌面、豆包桌面等；以实际检查为准。GCP 上 `empire-render-cpu` 的状态与费用核对 `RESOURCE_USAGE.md`，结束生产后按指南关闭/记录。

## 6. 交接归档

- 归档文件：`@@ARCHIVE_PATH@@`
- SHA-256：`@@ARCHIVE_SHA@@`
- 归档内每文件 SHA-256 与字节数见 `_handoff/MANIFEST.json`；恢复说明见 `_handoff/RESTORE.md`。
- DSH 会话：`_dsh_sessions/<session-id>/session.v4.jsonl.zstd`，是 DSH v4 JSONL 的 zstd 帧流，可用 Python 3.15 `compression.zstd` 或 `zstd` 解压；`_handoff/SESSIONS_INDEX.md` 有索引。会话归档用于追溯各 teammate 的详细上下文，任务事实仍以落盘产物为准。
- 归档是打包瞬间的完整任务快照；Antigravity 在原工作区继续，因此始终以实时磁盘状态和最新日志为准。
