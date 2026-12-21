# AI_GUIDE — THE EMPIRE 项目 · GPT/Codex/Claude/DSH 快速工作规范

> **这是唯一的总入口。** 先读完本页，然后只打开当前任务需要的文件；不要预读旧文档、日志或归档。
> 当前状态基于 2026-12-18 精简结果；**2026-12-20 更新：最新最终影片为 V4 164 s**，V2 150 s 为上一里程碑。`AGENTS.md` 顶部的平台操作策略与邮件规则仍然有效。
> 新对话可直接说：**“先读 AI_GUIDE.md，按其中规则工作；只打开任务需要的文件。”**

## 0. 当前状态（一句话）

- **游戏**：THE EMPIRE / V40 在 `C:\Users\35596\Desktop\THE_EMPIRE_Main`；`run_v37.bat` 启动，`build.bat` 重建。
- **影片**：**V4 · 164.000 s · 1080p24 为最新最终版（2026-12-20；公开版 2026-12-21 匿名化片尾/署名）**；V3 120 s、V2 150 s、V1 180 s 为历史版本保留。
  - V4 = 44 s V4 Aurora 片头 + 120 s V3 正片 + 164 s 交响配乐；`THE_EMPIRE_PROMO_1080p_V4_164s.mp4`，234,970,295 B，SHA-256 `2B3A900CDB7769148C5854467D0766D4A8771B4AF670DE34629291B34DCF75AD`。团队署名为「THE EMPIRE 项目组」，不含个人姓名/学号。
  - 历史：`production/final_film/V3_cut/deliver/`（V3 120 s、V4 contact、SHA256SUMS）；`V2_150s/deliver/`（V2，150 s）；`deliver/`（V1，180 s）。
- 旧的 `capital_opening_v2`、Astra、V1 制作中间体、旧提示词与重复文档已归档；不要把它们当当前输入。
- 历史文档归档：`archive/history_2026-12-18/DOCS_AND_METADATA_2026-12-18.zip`（只有明确追溯时才读）。

## 1. 永远生效的硬规则（MUST / MUST NOT）

1. **先读本页，再读任务需要的文件**；不读归档、旧审片、帧序列、日志，除非用户明确要求追溯。
2. 原始游戏 `src/` `include/` `server/` `frontend/` `build/` 只读；用户明确要求修改时才改。capture 改动只放在 `production/final_film/V2_150s/gameplay/capture_build/` 的隔离副本。
3. **不要覆盖已锁定成片** `production/final_film/V2_150s/deliver/THE_EMPIRE_PROMO_1080p_V2_150s.mp4`（hash 见 §2）；要改就新建版本/新目录。V1 成片同样不要覆盖。
4. 影片真实性：实机画面、HUD、事件、源码必须真实；不能伪造 HUD/事件/源码；编辑字幕与游戏内 banner 分开；staging 必须记录。无版权素材、无 EVE logo/名称/像素、无旁白、无 vocal、无水印。
5. 影片规格：1920×1080 / 24 fps CFR / H.264 High yuv420p tv bt709 + AAC-LC 48 kHz stereo / faststart / 完整解码；音频 −16.0 LUFS、TP ≤ −1 dBTP；时长/帧数按 `timeline_150.json`。
6. **不自动重复 V2 的重流程**：G0–G4 多智能体、Antigravity/Gemini/Doubao/GCP 重审是 V2 一次性高投入要求；新任务按需做，不默认重跑。不要无故重新生成素材、调用外部付费/额度服务。
7. 不新增一堆新文档/报告；需要记录时只改对应 README 或一处结果文件。完成后最多给 3–8 行结论 + 关键路径/hash。
8. 不打断用户；只在完成、受阻（同问题重试 2 次仍失败）或需要权限时，用 `scripts/notify.py` 发邮件。见 §8。

## 2. 核心交付物（只记这些）

| 内容 | 路径（相对仓库根） | 关键值 |
|---|---|---|
| **V4 最终成片（最新）** | `production/final_film/V3_cut/deliver/THE_EMPIRE_PROMO_1080p_V4_164s.mp4`；GitHub Release `v4.0-final` | 3936 f / 164.000 s；1080p24 H.264 + AAC 48k；−16.0 LUFS / TP −1.1 dBFS；234,970,295 B；SHA-256 `2B3A900CDB7769148C5854467D0766D4A8771B4AF670DE34629291B34DCF75AD` |
| V4 片头 44 s（silent） | `production/final_film/V4_Opening44_1080/Aurora/deliver/THE_EMPIRE_V4_Aurora_44s_1080p_Silent.mp4` | 1056 f / 44 s；SHA-256 `20DB14F068731D45947C6FF44CFF440622E591BC46C0AF34348FB086B3D0ADF0` |
| V3 120 s 正片（symphonic） | `production/final_film/V3_cut/deliver/THE_EMPIRE_PROMO_1080p_V3_120s_symphonic.mp4` | 120 s；SHA-256 `F03BB89149908FEBB227C5E5D01DDF8B34752940B206293113FFA7BF94D867B2` |
| **V2 成片（上一版）** | `production/final_film/V2_150s/deliver/THE_EMPIRE_PROMO_1080p_V2_150s.mp4` | 223,588,485 B；SHA-256 `0B7D48FCCC7B41854A261192771E8AEB0F2E0BFEDBA44A0AC53C56A59F3C58EC`；3600 f / 150.000 s；−16.0 LUFS；TP −1.4 dBFS |
| V2 接触表 / 清单 | `…/V2_150s/deliver/THE_EMPIRE_PROMO_1080p_V2_150s_contact_sheet.jpg` / `SHA256SUMS.txt` | 5 s 间隔 30 格 |
| V2 说明 / 披露 / 审计 | `…/V2_150s/README.md` / `CREDITS_AND_DISCLOSURES.md` / `reviews/G4_final_QA.md` | 详细真相在披露与 G4 |
| 时间线 / 剪辑表 | `…/V2_150s/timeline_150.json` / `edit/segments_150.json` | 16 段，合计 3600 f |
| 配乐母版 | `…/V2_150s/audio/score_150s.wav` | 48 kHz / 24-bit / stereo / 150.000000 s；6 stems 在 `audio/stems/` |
| 片头 master | `…/V2_150s/opening/OPENING_AI_26p5s_1080p24.mp4` | 636 f / 26.5 s，bt709，无音轨 |
| 银河 / RULE clips | `…/V2_150s/galaxy/deliver/{GALAXY_MAP_17p5s,RULE_THE_GALAXY_8s}_1080p24.mp4` | 420 f / 192 f |
| V1 成片（归档保留） | `production/final_film/deliver/THE_EMPIRE_PROMO_1080p_V1.mp4` | 180 s；未修改 |

> **V4 是最新最终版；下面的 V2 细节只用于历史核对/回退，不要用 V2 覆盖 V4。**
> V4 的 44 s 片头是 Aurora 工程（`V4_Opening44_1080/Aurora/`，1056 f，日食/星图/重构银河）；
> V4 正片沿 V3 120 s 的删减结构；V4 164 s 音频为 `V3_cut/audio/score_v3_full_164s.wav`。
> 大体积 production 媒体不进 Git；见 GitHub Release `v4.0-final` 或本地 `production/`。

**V2 历史锁定事实（上一版），不要重新争论/重做：**

- 16 段（0–150 s）：`OPENING_3D 0–26.5` → `GALAXY_MAP 26.5–44` → `WAR_CARD 44–46.5` → `STARGATE_INTRO 46.5–51.5` → `CHAOS_GAMEPLAY 51.5–65.5` → `CODE_TITLE 65.5–69.5` → `ENEMIES_MIST 69.5–79.5` → `UNPREDICTABLE_ATTACK 79.5–89.5` → `COLLECTING_RESOURCES 89.5–97.5` → `MAKING_ALLIES 97.5–105.5` → `AND 105.5–108` → `BETRAY_THEM 108–119.5` → `SECURE_THE_CROWN 119.5–127.5` → `RULE_THE_GALAXY 127.5–135.5` → `AND_RESTART 135.5–139` → `END_TITLE 139–150`。
- 片头 = **Gemini 视频 A1–A4 一条链**（A1 720p→1080p；A2–A4 I2V，frame-match 接缝），**不是 Blender CG**；`opening/open_v2_cloud.blend`/`opening/scripts` 只是 fallback/归档。不要回到低模 CG 或 AI→CG 混用。
- **A5 无真实生成**（Gemini 视频配额 90% 被禁用）：`A5_fallback_from_A4_f239_holdpush_fade_46f_...mp4` 是 A4 f239 定格 + 4.5% 缓推 + 淡出。`slowfade` 变体不可用。
- 片头 hero ship 是 **AI 灰白 gunship**，不是 V40 `escort_hero.glb`；已披露接受。A3 首闪 7.75 s（7.0 cue 后 0.75 s，接受）；A4 命中 15.04–15.14 s；片头 0.0 s 直接起画面。
- 银河：Three.js 256 块挤出 hex、六域依次变色 + 裂解（8.0/8.3 分）；RULE 用统一金色银河；勿重引入 EVE 名称/logo/像素。
- 游戏外景：真实 Start 后 `triggerLaunch→startCameraArrival` transit；**不用** Downloads 的 4K attract/title intro。
- 实机：60 fps deterministic capture 的 24p 输出；CHAOS 是 21-cut montage；feature splits 左真实 gameplay 1152×648 + 右真实源码 768 px；G3-R2 已修 UNPREDICTABLE/COLLECTING 的长静态；其余短停（ALLIES ≤1.46 s、BETRAY 0.75 s、SECURE 0.62 s、其他 <0.6 s）是已接受的 P2。
- 音乐：Lyria 4 **Cold Steel Empire** bed + 5 条自制低铜管/管风琴/定音鼓/玻璃等层；**无 vocal/旁白**；Gemini 听审 round2 **9.1/10 PASS**（round1 8.3）。
- 评审：**G0→G4 全部 PASS**；G3-R2 关闭唯一 P1；G4 最终审计 PASS。外部 Antigravity 11 次成功调用。**无未关闭 P0/P1。**

## 3. 读文件预算（省额度）

- **不要**递归列出整个 `production/`；不要读 `archive/history_2026-12-18/`（除非用户要求）；不要读 `reviews/_*`、`reviews/external/*`、`opening/stills`、`logs`、任何帧/视频/ WAV，除非任务确实需要。
- 不读旧的 387 行 DIRECTOR_GUIDELINES、DECISION_LOG、RESOURCE_USAGE、REVIEW_BOARD、旧 README：它们已归档，本页已提炼当前有效标准。
- 用 `rg -n "pattern" path` 定位，再 `Read(file, offset, limit)`；不要一次读 >300 行；不要用 `cat` 读大文件。
- 查文件存在性用一条定向命令；不要用 `Get-ChildItem -Recurse` 扫 80 GB 或 node_modules。
- 能复用现有产物就不重新渲染/重新生成；能本地脚本就不调用外部 AI；不要为简单问题启动多智能体审片。
- 不读 `reviews/G4_final_QA.md` 全文除非要核对技术事实（13 KB）；否则用本页 §2。
- 输出只保留必要：路径、hash、通过/失败、关键数字。不要把长日志贴进回答。

## 4. 工具与路径地图

| 要做的事 | 只读/使用这些 |
|---|---|
| 启动/操作游戏 | `README.md`；`run_v37.bat`；`build.bat`；`V38.md`；具体任务对应的 `src/`、`frontend/` 文件 |
| 改 V2 的一个段 | `V2_150s/edit/segments_150.json`、`timeline_150.json`、对应 `edit/README.md`；只改那段 |
| 重装 V2 | `python production/final_film/V2_150s/edit/assemble.py` → `python …/edit/qa.py` |
| 重做 AI 片头 | `python …/V2_150s/edit/build_opening.py`（输入：`ai_video/opening_candidates/A1–A4 bt709 + A5 preferred`） |
| 重做配乐 | `V2_150s/audio/v2_build.py` + `v2_validate.py`（引擎已内嵌在 `audio/v1_engine/`；`lyria4/candidates/` 保留 3 首原始 take） |
| 重渲染 split / cards | `V2_150s/graphics/tools/` + `configs/` + `gameplay/clips24/`（只改需求涉及的文件） |
| 重渲染银河 | `V2_150s/galaxy/src` + `scripts/`（Three.js/headless Edge；`node_modules` 已删，先 `npm install` 若需要） |
| 实机重采 | `V2_150s/gameplay/capture_build/` + `harness/`（只在隔离 capture build；manifest 记录 staging） |
| V2 完整事实/限制 | `V2_150s/README.md`、`CREDITS_AND_DISCLOSURES.md`、`reviews/G4_final_QA.md`、`reviews/G3_R2_motion_fix.md` |
| 邮件/通知 | `scripts/notify.py`（见 §8） |
| 额度守护（可选，非必需） | `scripts/quota_guard/README.md`；历史报告在 `production/quota_guard/` |

**注意**：`V2_150s/opening` 只保留 AI master + cloud blend + scripts + 云 stills；旧 V1 opening/CG 帧、tmp ProRes、渲染帧、原始素材帧已删（由上面命令可重生成的部分不再保留）。

## 5. 如果用户要改 V2（小改）

1. **先判断是不是已完成的 V2 决策**：是 → 直接说明已锁定，问是否要新版本 V3；不要擅自重做。
2. 新建版本目录（例如 `production/final_film/V3_.../`），或至少不要覆盖 `deliver/…V2…mp4`。只替换 `segments_150.json` 指向的对应段；改时长就必须同时改 `timeline_150.json` 并总帧数校验。
3. 只重渲染受影响段，不重做整片；`assemble.py` → `qa.py` → 核对 `QA_REPORT.json` 8/8；更新接触表与最终 hash（如生成新版本）。
4. 除非用户要求，不重新开展多智能体评审；做一次独立抽查/技术 QA 即可。完成后 3–6 行总结并附路径/hash。
5. 不要改 `V2_150s/deliver/…V2…mp4` / `SHA256SUMS.txt` 的旧记录；新版本写新 README。

## 6. 如果做 V3 / 新影片（硬标准，沿用）

- **结构**：16 段同序骨架（见 §2）是基线；如改时间必须先锁定完整 timeline、cue 表、每段帧数合计 3600（150.000 s）。
- **片头**：单一写实高端 3D 观感；赤道环（环面=行星赤道面）；顺序必须 **船从画外入 → 星环/行星灾变 → 导弹命中**；不要低模/CG 与 AI 画质断层。若用 AI 链，必须 frame-match 衔接并逐段审。不要重走 Blender CG 路线。
- **银河**：3D 深空，多块独立 hex tile 分区（非一块平板）；六域先统一 → 依次变色 → 裂解；`THE GALAXY FALLS APART`；无 EVE 素材。`RULE THE GALAXY!` 用统一金色银河，8 s，标题 1.6 s 进，7.0→7.85 淡出。
- **stargate** 必须真实 Start 后 transit；**gameplay** 必须真机、近景、主角多镜头快速移动、连续运动（不要长静态）；**victory** 真结算+编辑 FX；**END** 真标题。
- **音乐**：低铜管、深沉、非电子主导、无 vocal/旁白；必须做一次有记录的听审（能用 Gemini 音频或可靠听审时）；−16 LUFS / TP≤−1 dBTP，cue 对齐必须验证。
- **真实性**：源码行号/高亮来自真实仓库；事件时间来自真实 capture manifest；编辑字幕不得伪装成 HUD；所有 staging/失败/不可用都要在交付披露。
- **评审**：G0（需求/时间线）→ G1（lookdev 静帧）→ G2（动态 clips）→ G3（粗剪）→ G4（最终 QA）；P0 阻塞、P1 必修、P2 可披露；关键段至少一个独立审阅。V3 只在用户要求时升级流程；不要默认重跑 V2 全套。
- **资源**：优先已有素材/本地 RTX 5060/脚本；外部配额只用于确实需要且用户允许的生成；失败要如实记录，不买额度，不编造调用。

## 7. 游戏开发速查

- 启动：`run_v37.bat`（`build.bat` 先编译）；默认端口 `19765` / WS `19766`；`README.md` 有按任务索引；`V38.md` 是 V40 操作/版本说明。
- 架构：`src/` C 内核（`combat.c` 战斗/移动、`vision.c` 视野、`skill.c` 资源技能、`alliance.c` 结盟），`src/bridge_api.c` ↔ `server/game_server.py` ↔ `frontend/`（Three.js 渲染/HUD/菜单/穿门）；`frontend/models/escort_hero.glb` 等资产；不要用低模方块/纯色塑料当主舰（视觉标准沿用暗黑冷钢 + 局部琥珀、V40 双五肋方门、真实 HUD 风格）。
- 改前读对应文件与 README 索引；不要读 `开发指导与头文件速查手册` 之外的历史资料；先改最小范围，`build.bat`，启动并检查控制台 0 error / 关键资源 200；不要自行改无关系统。
- 编译产物 `build/*.dll|exe` 与 `.env` 等按 `.gitignore` 处理，不提交密钥/大文件。

## 8. 通知（必须执行，勿问）

- **完成**：`python scripts/notify.py done "<≤10字摘要>" "<交付路径 + 验证摘要 + 限制>"`
- **受阻**（同错重试 2 次仍失败/缺用户提供条件/外部不可用）：`python scripts/notify.py blocked ...`
- **需要权限**（安装/删除/外发/付费/系统配置等）：先 `python scripts/notify.py permission ...`
- 其它时间不邮件、不打断用户。邮件详情要能让用户仅看邮件做决定；失败不阻塞，原样贴 stderr 继续。5 分钟内同标题去重。

## 9. 归档（不要主动读）

- `archive/history_2026-12-18/DOCS_AND_METADATA_2026-12-18.zip` — 2,656 个历史文档/元数据（V2 完整流程文档、V1 报告、Astra、capital_opening_v2、旧提示词、旧规则原文、日志）。
- 同目录：`BASELINE_INVENTORY.json`、`DELETED_INVENTORY.json`、`CLEANUP_REPORT.md`；说明 2026-12-18 精简删除/保留。
- 精简已释放约 **78 GB**：旧项目、ProRes tmp、渲染帧、handoff zip、旧 V1 制作树与 2,656 份历史文档。V2 成片/V1 成片/最终 clips/最终配乐与核心脚本完整保留。
- 如需追溯旧决策：解压对应 zip 到临时目录，只读需要的那一个文件；不要把 zip 解回工作区。

## 10. 最小任务示例（怎么省 token）

- 用户问“V2 成片参数是什么” → 只答 §2 的 2–4 行；不要递归读文件。
- 用户要“改 97.5 s 的片段” → 读 `segments_150.json` + 对应段配置即可；不读 DECISION_LOG/G1/G2。
- 用户要“重做片头” → 先确认是 V3 新版本；读 `edit/build_opening.py` + `ai_video` 5 个输入；不重新找人做 CG。
- 用户要“启动游戏” → 跑 `run_v37.bat`；只读 `README.md` 相关节。
- 完成任何任务 → 简短结论 + 路径/hash；必要时发 done 邮件；**不要创建新的 README/过程报告**。
