# THE EMPIRE — Astra 多智能体电影级宣传片生产系统报告

**Phase 1 完成 + Phase 2 Astra 创作接管报告**  
日期：2026-12-15（Asia/Shanghai）  
项目：`《帝国余烬：暗林法则》 / THE EMPIRE: Ember Protocol`  
工作区：`C:\Users\35596\Desktop\THE_EMPIRE_Main`  
分支 / 基线：`feat/v40-training` @ `2a43d80`

> **当前状态：Phase 1 已完成；Astra 已在 Phase 2 直接完成核心创意与技术规范；Gate 1 等待用户审批。**  
> **尚未启动 10–15 秒技术样片、尚未启动全片制作。**

---

## 0. 执行摘要

1. **ORCA 已实际接管编排。** ORCA 1.4.307 已启动并通过运行时检查；项目已注册为 ORCA 仓库；Run `run_6be1492a0872` 下共 7 个任务记录，6 个完成、1 个首次派发失败（Gemini CLI 未登录），所有失败与替代路径均已留痕。
2. **Gemini CLI 当前不可作为工作 Agent。** 安装存在，但首次派发返回 `notSignedIn` 和「Gemini Code Assist for individuals is no longer supported；迁移到 Antigravity」。Agent A 的 Gemini 研究角色改由 **Antigravity / Gemini 4 Neon** 执行；Agent B 同样由 Antigravity 执行。
3. **GPT-6.3 Astra 已确认可用并已实际工作。** ORCA 以 `codex / gpt-6.3-astra / ultra / structured` 启动 Astra；它直接读取游戏源码与 Phase 1 资料，查看了参考图，按时间点读取了 10 秒片头，实际「听了」5 条原始 SFX，并用现有 DLL 复现了训练第 27 课的关键事件帧，随后产出核心创作规范与 15 秒样片设计。
4. **Astra 的关键能力边界已实测。** 原图读取、带时间戳的视频取帧、直接音频听辨、代码/工程工具可用；**持续视频播放未验证，Subagents 未做端到端验证，Persistent 模式经 ORCA `worker-start` 被拒绝**（模型目录虽列出 `persistent`，实际以 `ultra` 启动）。
5. **技术路线已收敛。** 无 Unreal Engine 可用；不安装重复重型引擎。推荐并已被 Astra 样片规格采用：**Blender 5.3.1 Cycles OptiX（门体电影近景） + 原生 Three.js r170 / V40 实机逐帧回放（穿门与战术主镜头） + FFmpeg 总装/编码**。样片零付费、仅本地 RTX 5060。
6. **质量结论。** 独立 QA 的 L1 结论为 **READY WITH RESERVATIONS**：代码与资产无阻断性损坏（C 内核自测 67/67、7 个 GLB 全部可解析、5 条 SFX 可解码、静态引用无缺失），但存在真实的内容与工具缺口：**无配乐、无旁白、片头视频无声、无 V37–V40 实机录像、Remotion 依赖未安装**。技术报告中的星门面数等事实误差已按 L1 意见更正。
7. **Astra 的创作定案。** 60 秒初版提案名为《最后一个盟友》；15 秒技术样片为 S15-v01，四镜 1080p30，主镜头 T03「左下角的盟友」——五秒固定视角，最后一个外敌消失后，左下角盟友在原地变为敌人。Gate 1 请求批准：**墨黑冷钢 + 局部琥珀、V40 方门连续穿越、T03 为主镜头**。
8. **没有越权进入全片。** `shot_manifest.json` 明确标注 `status: design_only_pending_user_gate_1`、`execution_authorized: false`、`full_film_authorized: false`。按项目规则，Gate 1、Gate 2 必须由用户明确批准。

---

## 1. Astra 实际可用能力

### 1.1 路由与实际启动

| 项目 | 实测结果 | 证据 |
|---|---|---|
| 模型 | `gpt-6.3-astra`，Codex，默认模型 | `orca agent models --agent codex --json`；本机 `~/.codex/config.toml` |
| 推理强度 | 目录列出 low/medium/high/xhigh/max/ultra/persistent；默认 `ultra` | ORCA 模型列表 |
| 本次实际启动 | `ultra`，structured worker | [dispatch_astra_phase2.json](production/orca/dispatch_astra_phase2.json) |
| 任务结果 | Phase 2 完成；十份设计/核验文档、审阅板、时间表 | [ASTRA_PRODUCTION_PLAN.md](production/astra/ASTRA_PRODUCTION_PLAN.md) |

**Persistent Mode：** 先尝试以 `--effort persistent` 启动，ORCA 明确拒绝：`Agent codex model gpt-6.3-astra does not support effort persistent.` 因此本报告中 Persistent Mode **不算可用**；实际使用 `ultra`。跨阶段连续工作目前依靠 ORCA Run、持久会话与落盘文档，而非已验证的 Persistent Mode。

**Subagents：** 本机 Codex 配置有 `multi_agent_v2 = true`，Codex 协作/派发接口可见；但本次任务为了保持 Astra 的直接创作责任，Astra 没有实际启动子代理，Subagent 端到端链路仍属「配置可见、未实测」。

### 1.2 本轮实际验证的能力

| 能力 | 状态 | 本轮实际验证 |
|---|---|---|
| 复杂推理与创作决策 | **已验证** | 通读源码、研究、技术、QA 报告；选定 60 秒叙事与 15 秒样片结构；裁决 V29/V40 视觉冲突、星门版本、Adobe 禁令、Bloom 取舍 |
| 代码与工程工具 | **已验证** | PowerShell、Python、Node REPL、Git、FFmpeg/ffprobe、Blender 后台查询、NVIDIA 查询；读取和写入工作区文件；用现有 DLL 做内存事件复现 |
| 视觉/静帧理解 | **已验证** | `view_image` 直接查看 V29、V35 参考图与抽帧；描述构图、灯距、尾焰与战场差异 |
| 视频理解 | **部分验证** | `get_metadata` + `video_view` 读取 10 秒 MP4：1 fps 取 10 帧、0–0.4 s 按 30 fps 取 12 帧；识别出开头 6 帧菜单残帧、前后节奏与无穿门。未验证连续播放，未逐帧审完 300 帧 |
| 音频理解 | **已验证（直接听辨）** | 通过 Node `nodeRepl.emitAudio` → `audio(block)` 直接听取 5 条 MP3，无转写替代；逐条记录起音、低频、尾响与剪接影响 |
| 音乐/VO 审听 | **无素材可审** | 仓库无 BGM、无 VO；片头视频无音轨；历史标签里的 5.17 秒随片音轨不计作可用配乐 |
| 有声音画同步 | **未验证** | 没有带可用音轨的候选视频；样片阶段须重新试听并测同步 |
| Blender/GPU 能力 | **部分验证** | 查询并设定 OptiX/CUDA、设备、2048 纹理限制、降噪；未测 1080p 实际帧时 |
| 游戏逻辑复现 | **已验证** | 现有 `build/empire_core.dll` 上运行 `empire_train(27)` 固定步进；两遍在 tick 126 出现死亡与解盟，tick 125/126、269/270 交叉核对 |
| Subagents | **配置可见，未实测** | Codex 协作接口/`multi_agent_v2` 存在；未实际派发 |
| 计算机操作/无人值守自动化 | **配置可见，未使用** | Codex 计算机使用插件与自动化接口可见；本轮未用其操作桌面或创建定时任务 |

> 完整证据见 [ASTRA_CAPABILITY_AUDIT.md](production/astra/ASTRA_CAPABILITY_AUDIT.md)。其结论严格区分「实测 / 登记 / 设计」。

---

## 2. ORCA Agent 配置与分工

### 2.1 ORCA 运行状态

| 项目 | 值 |
|---|---|
| ORCA CLI / App | 1.4.307 |
| Host | `local` |
| Runtime ID | `d8d1a14f-c1c1-4f48-bb04-33080bb7912f`（Phase 1/2 执行会话；ORCA 重启后会变化） |
| 项目仓库 | `THE_EMPIRE_Main`（`b4975350-d90f-4139-abd2-c8db207c32ed`） |
| 协调终端 | `term_8ebd11c7-89be-4f5a-8080-cf2a2dd7cffb`（该执行会话；重启后需新建） |
| Run | `run_6be1492a0872` |
| 任务结果 | 6 completed / 1 failed（首次 Gemini CLI 派发） |
| 未授权事项 | 无付费云资源、无大软件安装、无凭据输出、无游戏源码/资产修改 |

ORCA 已重新启动并处于 `ready` 状态；仓库注册与 Run `run_6be1492a0872` 在重启后仍保留。Runtime ID 与终端句柄属于单个 ORCA 进程，不应作为长期标识；长期标识是仓库 ID、Run ID 与落盘文件。

### 2.2 实际 Agent 分队

| 角色 | ORCA Agent | 模型 | 产出 |
|---|---|---|---|
| 执行制片 / 协调 | DSH（本会话） | DeepSeek Harness | [production/orca](production/orca)、[production/coordination](production/coordination)、本报告 |
| Agent A：游戏世界观与视觉研究（Gemini 角色） | **Antigravity**（Gemini CLI 不可用后的替代） | `gemini-4-neon` | [GAME_BIBLE.md](production/research/GAME_BIBLE.md)、[GAME_ASSET_INVENTORY.md](production/research/GAME_ASSET_INVENTORY.md)、[VISUAL_REFERENCE_REPORT.md](production/research/VISUAL_REFERENCE_REPORT.md) |
| Agent B：技术制作工程 | **Antigravity** | `gemini-4-neon` | [TECHNICAL_ENVIRONMENT_REPORT.md](production/technical/TECHNICAL_ENVIRONMENT_REPORT.md)、[3D_PIPELINE_REPORT.md](production/technical/3D_PIPELINE_REPORT.md)、[GPU_COMPATIBILITY_REPORT.md](production/technical/GPU_COMPATIBILITY_REPORT.md) |
| Agent C：DSH | DSH | DeepSeek Harness | ORCA 审计、任务系统、目录与汇总 |
| Agent D：Codex 技术工作区 | **Codex / Astra**（不计为另一个独立 Agent） | `gpt-6.3-astra` | [production/astra](production/astra) |
| Agent E：独立 QA | **DSH / DeepSeek**（非 Astra） | `deepseek-account/deepseek-v4-pro` | [BASELINE_QA_REPORT.md](production/qa/BASELINE_QA_REPORT.md)、[PHASE1_L1_CROSS_REVIEW.md](production/qa/PHASE1_L1_CROSS_REVIEW.md)、[QA_CHECKLIST.md](production/qa/QA_CHECKLIST.md)、`qa_l0_results.json` |

### 2.3 已核实的 Agent 可用性

- ORCA 当前列出：`claude`、`codex`、`opencode`、`gemini`、`antigravity`、`dsh`。
- `claude`：provider account **signed out**；未投入使用。
- `gemini`：CLI/App 存在，但 ORCA worker 首次启动报 `notSignedIn`，且产品提示个人版已不再支持；**不可用**。Gemini 模型改由 Antigravity 提供。
- `codex`：`gpt-6.3-astra` 默认可用；另有 `gpt-6.2-sol`、`gpt-6.2-astra` 等。
- `antigravity`：`gemini-4-neon`、`gemini-4-carbon`、`gemini-4-hydrogen`、多个 orchestrator、Claude Opus 5.5 / Sonnet 5.5 等。
- `dsh`：本次 QA 实际使用 `deepseek-account/deepseek-v4-pro`。

### 2.4 派发与失败留痕

| 任务 | 派发 ID | 结果 |
|---|---|---|
| 研究（Gemini CLI 首次尝试） | `ctx_ad6bb8841113` | **失败**：`notSignedIn`；残留 worker 已释放 |
| 研究（Antigravity 替代） | `ctx_12625f358afb` | 完成 |
| 技术环境/3D/GPU 审计 | `ctx_e267522f8090` | 完成 |
| 独立基线 QA / L0 | `ctx_8855cd21e6e7` | 完成 |
| 独立 QA L1 交叉复核 | `ctx_f735c23c5d4d` | 完成；READY WITH RESERVATIONS |
| 技术报告事实更正 | `ctx_6271f88f73a1` | 完成 |
| Astra Phase 2 创作与技术规范 | `ctx_8c53127b284a` | 完成 |

完整命令与证据见 [PHASE1_EXECUTION_LOG.md](production/coordination/PHASE1_EXECUTION_LOG.md)。

---

## 3. Phase 1 核心发现

### 3.1 游戏与资产

- 现行基线为 V40：C11 四模块内核 + Python 标准库桥接 + Three.js r170 WebGL2 前端；`4800×3600` 战区、6 星域、14 颗战术行星、6 支舰队、3 阶段、20 项技能/资源。
- 游戏内「帝国档案」仍写「18 种禁断科技」，但实装已经是 **20 项**（12 主动、7 被动、1 即时补给）。宣传片不得上屏旧数字 18。
- 现有可用 3D 资产为 4 个主 GLB：`gate_v37.glb`、`flagship_hero.glb`、`escort_hero.glb`、`enemy_cruiser.glb`；另有 3 个归档 GLB（旧星门单翼/双钳、旧 3D 标题笔画）。
- **星门权威计数：** 源资产 **7 个唯一 Mesh / 64 primitives / 161,070 顶点 / 84,960 三角面**；左右双门实例化后为 **26 个 Mesh 对象 / 369,832 渲染三角面**。加旗舰与 3 艘护卫，基础场景约 **435,489 三角面**。不再使用「37 万面资产」的模糊说法，也不采用有争议的实例累加顶点数。
- 7 个 GLB 全部无内置动画；运动都来自代码。模型面数健康，但运行时装甲、尾焰、行星、星门光轨、迷雾与特效都由 JS/Shader 生成，**裸 GLB 与实机观感不相同**。
- 无 BGM、无 VO。仅有 5 条 SFX（engine_ignite、alert_protocol、explosion、shield_on、laser_fire），已实测无削波，但响度分散（约 −10.6 至 −22.6 LUFS）。
- 根目录 `the_empire_title_intro_10s.mp4`：1920×1080、30 fps、10.000 s、300 帧、H.264，**无音轨**，标签为 `yuvj420p/pc/bt470bg`，开头 0.00–0.17 s 存在 6 帧旧菜单残帧；是 v29 录屏参考，不包含穿门或战斗。
- 当前没有 V37–V40 实机战斗/穿门录像，没有预渲染 VFX 目录，没有现成 Remotion 合成组件。
- 仓库旧标签 `v37-original` 可恢复历史星球贴图、顶视舰图、旧标题背景视频（其中含 5.17 秒低音量环境音）、字体等；它们不属于当前 V40 实机资产。

### 3.2 必须由 Astra 裁决的规范冲突（已裁决）

| 冲突 | 证据 | Astra 的裁决 |
|---|---|---|
| `PIPELINE.md` 推荐 After Effects / `after-effects-mcp` vs 交接和 README 禁用 Adobe | `PIPELINE.md:40-41,72`；`archive/00_READ_ME_FIRST_HANDOVER.md:15,85`；`README.md:29` | 禁用 Adobe；样片采用 Blender + WebGL + FFmpeg 本地链路 |
| v29/v35 极黑冷紫 vs V37–V40 暖琥珀主光 + 冷蓝补光 | `archive/00_READ_ME_FIRST_HANDOVER.md:76-79`；`frontend/renderer.js`、`frontend/firmament.js` | **形体/星门/舰船取 V40，黑位和留白向 V29 靠；暖光只落在有来源的局部表面** |
| 旧星门造型铁律用 `stargate_wing_user.glb` vs 现行 `gate_v37.glb` | 归档 vs `frontend/transit.js`、`frontend/models/gate_v37.glb` | 使用 **V40 现行双门五肋 `gate_v37.glb`** |
| `PIPELINE.md` 要求实战全屏 Bloom vs V39/V40 实战关闭全屏 Bloom | `README.md:15`；`frontend/renderer.js` | 实战保持 V39/V40 的清晰直采样；样片 T03/T04 不做光晕 |
| 文档中的旧端口、`public/models/`、护卫 8,000 面上限、18 项技能 | 多份文档 vs 实装 | 以实际启动链、实装 13,886 面护卫与 20 项技能为准；文档偏差列为低风险技术债 |

完整清单见 [VISUAL_REFERENCE_REPORT.md](production/research/VISUAL_REFERENCE_REPORT.md) 第 3 节。

### 3.3 技术环境与 3D 管线

**已核实的本地条件：**

- Windows 11、Intel i9-14900HX（24C/32T）、15.71 GB RAM、C: 可用约 82.65 GB、D: 可用约 37.25 GB。
- NVIDIA GeForce RTX 5060 Laptop GPU：**8151 MiB VRAM、Compute Capability 12.0（sm_120）、驱动 616.56、CUDA UMD 13.4**；无独立 `nvcc`，但 Blender 与 FFmpeg 自带所需运行时。
- Blender **5.3.1**（不在 PATH；`C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`）；Python 3.15.2；Node 24.22.3；FFmpeg 9.1 且支持 NVENC；Git 2.55.0；GCC 16.2.0。
- Blender 5.3.1 后台 Python 与全部 7 个 GLB 导入通过；Cycles **OptiX 与 CUDA** 可枚举设备并完成 ≤256×256、8 spp 有界测试；1080p 性能**尚未实测**，不得把 256² 结果外推为承诺。
- 无 Unreal Engine、无 ComfyUI 本地服务、无 HyperFrames、无 Docker、无 WSL 发行版、无 CUDA Toolkit、无独立 Chrome（有 Edge 159 与 Playwright Chromium 156）。
- 无头 Edge/Chromium 可创建 WebGL2 与浮点渲染缓冲，但默认落到 **Intel UHD 核显**，不是 RTX 5060；实时录屏可能掉帧，必须逐帧确定性抓取或在 Windows 图形设置绑定独显。
- 审计期间系统空闲 RAM 仅约 2.1 GB；Blender / WebGL 捕捉 / 编码必须串行，不能在未释放后台进程时并跑。

**Astra 样片采用的最终路线（非技术审计的初始建议）：**

| 镜头 | 来源 | 说明 |
|---|---|---|
| T01 门内的一线光 | Blender 5.3.1 Cycles / RTX 5060 OptiX | 只用 `gate_v37.glb`，线性 half EXR，AgX 视图，65 mm 横移 |
| T02 四舰穿门 | 原生 Three.js r170 / V40 场景 | 逐帧确定性回放，连续镜头，垂直视场 42°，五组感应肋在预测帧 108/111/115/118/121 点亮 |
| T03 左下角的盟友（主镜头） | V40 第 27 课 / 标准 DLL 驱动 | 固定 5 秒；F273（tick 126）真实触发解盟，不伪造事件；必须保留训练场标识与原生 HUD |
| T04 双语落款 | 本地独立排版页 | V40 字形/分笔逻辑，Cinzel 400 + 已核准中文字体 |

输出：1920×1080、30p、15.000 s、450 帧；母版 ProRes 422 HQ、审片版 H.264 CRF 16；48 kHz/24-bit 立体声；不再依赖空白 Remotion 项目或 `npm ci`。技术审计最初建议的三层混合包含 Remotion，Astra 在最终样片规格中因降低依赖与保护源代码而改为上述路径。

完整技术依据见 [3D_PIPELINE_REPORT.md](production/technical/3D_PIPELINE_REPORT.md) 与 [ASTRA_RENDERING_SPEC.md](production/astra/ASTRA_RENDERING_SPEC.md)。

---

## 4. GPU 与外部算力方案

### 4.1 本地优先，样片零云端费用

- **样片全部工作使用本地 RTX 5060 Laptop GPU**；成本上限 **¥0**；不启动云实例、不购买资源、不安装大型新引擎。
- Blender Cycles 首选 **OptiX**，失败时同镜改 **CUDA + OIDN** 并整镜统一后端；T02/T03 是 WebGL2 采集。
- 显存与内存守则：整机显存已用 >6,144 MiB 暂停、≥6,800 MiB 停本作业；开始前可用 RAM ≥2,048 MiB、运行中 <1,024 MiB 即停；三分钟内只有一个重图形作业；断电/换页风险优先于赶工。
- 首轮 Blender 批次上限 15 分钟；样片离线总预算先限 45 分钟；超过即停并报告，不自行转云。

### 4.2 云端核查结论

- Google Cloud SDK 595.0.0 已安装，本地有认证项，但**未设置 project/region/zone**；计费、赠金与 GPU 配额都未查询，不视为可用。
- Google Colab：本机无 CLI / 隧道路由，未配置账号；不作为自动化主路线。
- AMD Radeon Cloud：本机无相关配置且无 AMD GPU；不纳入。
- 云端（含 GCP GPU）只能在 **Gate 2 之后**、用户另行明确批准项目、预算、区域和自动关机策略后启用；任何云端目标或 `max_cost_usd > 0` 默认阻断。

### 4.3 统一渲染任务接口提案

技术报告给出了 `job.json` 协议：输入/输出、引擎、帧段、采样/降噪、日志、断点续渲、成本守卫、自动关机字段。正式使用前还必须由 Astra 的 `shot_manifest.json` 与 QA 的 `QA_CHECKLIST.md` 共同约束。当前仅为提案，**未实现调度器**。

---

## 5. 音乐与音画同步方案

### 5.1 素材现状

- 无配乐、无 BGM、无旁白、无官方主题曲；片头 MP4 无声，因此不能用它测试有声音画同步。
- Astra 已直接听辨 5 条 SFX：engine_ignite 为亮噪起音+低沉推力+尾部留白；alert_protocol 是粗厚长鸣；laser_fire 是尖短刮擦瞬态；shield_on 是高频气声亮滑音；explosion 是低重撞击后远散。这些是「听」的结果，不是转写或仅凭响度表。
- SFX 响度已由 QA 实测（约 −10.6 至 −22.6 LUFS，真峰值均低于 0 dBFS），不可逐条拉平后直接混；样片按相对原片增益起点重新做增益分级。

### 5.2 Astra 的音乐方向

- 样片定为 **120 BPM、4/4、D 为中心、四五度骨架、两把「声部」一问一答** 的本地原创工作曲《回讯》；备选《空席》。首阶段不选用现成歌曲、影视旋律或历史随片音轨。
- 声音叙事与画面同一结构：第一声部先出现，同盟建立后第二声部从左侧应答；F240 问句落下，**F270 预期应答缺席**，F273 才发生熔断；片尾只剩一个 D3，不奏凯旋式终止。
- 5 条 SFX 在 F060（点火）、F108/111/115/118/121（五肋）、F241（激光）、F273（爆炸）、F360（标题）按真实事件对位；训练场景**不叠加**正式局红牌警报。
- 若最终采用外部授权/委约音乐，需先拿到曲名、作者、同步权范围、费用与可拆 stems，并在指定事件做到「能单独拿掉应答」；目前**没有购买、下载或声称获得任何授权**。

### 5.3 审听与验收

- 48 kHz 浮点工程、24-bit PCM、450 帧对应每声道 720,000 采样。
- 交片前由 Astra 实际审听两版 A/B（同响度），并在耳机、单声道/小扬声器等条件下复核；若后续版本无法直接听，必须把原音与混音 WAV 交可听音审片者，响度表、波形、转录都不能替代试听。
- 混音目标：−16 LUFS-I ±1，母版 ≤ −1 dBTP；有声音画同步误差 ≤1 帧；完整解码与音轨对齐由独立 QA 复核。
- 当前音乐尚未制作；上述是 Astra 已定方向与 QA 协议，不是已完成成果。

---

## 6. Astra 核心创作计划

### 6.1 全片提案

- 概念名：《最后一个盟友》 / **“The Last Ally”**（工作名）。  
- 观众带走的一句话：**结盟能帮你活到最后；只剩你们时，协定会拆散你们。**
- 规格：**60 秒、16:9、1920×1080、30p、双声道、无旁白**；中文叙事，英文主标。
- 叙事结构：门内尺度的敬畏（0–8 s）→ 迷雾里逐步探明（8–18 s）→ 结盟带来真实收益（18–30 s）→ 并肩对抗最后外敌（30–42 s）→ 最后外敌消失、协议熔断、音乐断句（42–48 s）→ 对准旧盟友但停在再次开火前（48–54 s）→ 双语片名与未获回答的低音（54–60 s）。
- 正典红线：20 项技能，星历 4192，六支舰队/六星域/14 颗战术行星；临时同盟最多 3 名存活成员，只在最后外敌清零且仅剩一个同盟时自动解散。不得演成玩家按键解约或主动选择背叛。第 27 课是演习，必须保留演习标识，不能伪装成同一局。

### 6.2 15 秒技术样片 S15-v01

主镜头 **T03「左下角的盟友」**：7.000–12.000 s，五秒不切。右侧最后外敌消失，左下角一直未动的预备舰在原位转为敌对；玩家实际指向箭头缓慢转回旧友，停在再次开火之前。名字、位置、瞄准线三重提示必须让观众在静音下也能看懂。

| 镜号 | 时长 | 内容 | 来源 |
|---|---:|---|---|
| T01 | 2 s | 门内一线光、内壁尺度 | Blender Cycles / `gate_v37.glb` |
| T02 | 5 s | 四舰点火、穿五组感应肋、护卫离队、镜头上拉接管 | 原生 V40 Three.js |
| T03 | 5 s | 最后一个外敌消失；左下盟友原位变敌；停火与犹豫 | V40 第 27 课，标准 DLL 状态回放 |
| T04 | 3 s | 以瞄准线方向切入 `THE EMPIRE` / 中文副标 | 独立本地排版页 |

### 6.3 视觉、摄影、3D、灯材的定案

- **色彩：** 外围 `#010104` / 实机底 `#010306`，冷钢与靛紫反射 `#11131E` / `#373950`，字标银 `#DCE4F1`，盟舰→敌对 `#91C5CD → #E1A39B`；暖琥珀 `#FFB273` / `#F1C080` 只用于有出处的局部光。
- **摄影：** 门肋 65 mm；实机垂直 FOV 42°（约 26.4 mm）；T03 固定 zoom 1.30，不追靶、不震屏、不变速；全片只有两次重要视线转移（沿门纵深→回到玩家；右侧胜利→发现左下危险）。
- **3D：** 资产冻结在现役 4 个 GLB；不新增舰级、不重造主舰、不用基础体拼装、不把归档单翼模型混入现役双门；离线舰体近景只允许从现役网格与装甲层复制对齐，单舰额外面数先控制在 10k 内。
- **灯光/材质：** T01 黑世界起步，主光暖白/补光冷蓝/后上银紫轮廓，与 Three 现行光向统一；门体大面金属度约 0.65–0.82、粗糙度 0.61–0.78，只沿既有倒角出亮边；不给所有舰体加满身灯带，不把战场迷雾渲成紫烟。
- **字体：** 片名 Cinzel 400、86 px、字距 0.24 em；中文「帝国余烬 · 暗林法则」32 px、字距 0.24 em；中文字体未随库提供，交付前必须锁定获准字体与字形图，避免回退/缺字。

完整条文见 [ASTRA_CREATIVE_BRIEF.md](production/astra/ASTRA_CREATIVE_BRIEF.md)、[ASTRA_ART_DIRECTION.md](production/astra/ASTRA_ART_DIRECTION.md)、[ASTRA_CINEMATOGRAPHY_GUIDE.md](production/astra/ASTRA_CINEMATOGRAPHY_GUIDE.md)、[ASTRA_3D_ASSET_DESIGN.md](production/astra/ASTRA_3D_ASSET_DESIGN.md)、[ASTRA_LIGHTING_AND_MATERIAL_GUIDE.md](production/astra/ASTRA_LIGHTING_AND_MATERIAL_GUIDE.md) 与 [ASTRA_SHOT_DESIGN.md](production/astra/ASTRA_SHOT_DESIGN.md)。

### 6.4 用户审批关卡

**Gate 1 — 现在等待用户**

需明确批准：

1. 墨黑冷钢、局部琥珀的整体视觉；
2. 使用现行 V40 双门五肋、方门连续穿越；
3. T03「左下角的盟友」作为主镜头。

建议回复：

> 「批准 Gate 1 的视觉方向和 T03 主镜头，仅制作 S15-v01 的 15 秒完整技术样片。」

批准前不得开始样片渲染，更不得开始全片；如要修改，直接指出视觉或主镜头变更点，Astra 修订后再审。

**Gate 2 — 样片完成后**

只有在用户看完指定版本的完整 15 秒带声样片并明确批准后，才开放 60 秒全片制作。静帧认可、技术通过、协调者转述预期均不能代替 Gate 2。即使 Gate 2 通过，公开发布、云费用、购买、源码修改与 Git 提交仍需单独授权。

---

## 7. 独立 QA 与事实校正

### 7.1 基准 QA 结果

- C 内核 `build/empire_cli.exe`：退出 0，**67/67 自测通过**；`empire_core.dll` ctypes 加载正常；`server.game_server` 可导入。
- 7 个 GLB 全部是有效 glTF 2.0；无外部 buffer、无 Draco/meshopt 压缩依赖；POSITION 有限；无内置动画。
- 25 个静态引用全部解析；无缺失运行资产。
- 10 秒片头视频可解码，但无音轨、颜色标签非标准；5 条 SFX 全部可解码、无削波。
- L0 机器记录共 30 项：**20 pass / 8 warn / 2 fail**；2 个 fail 属于媒体/资产缺口，不是源码损坏。
- 无 BGM、无 VO、无 V37–V40 实战录屏、Remotion 依赖未安装。

### 7.2 L1 交叉复核与更正

QA L1 给出 **READY WITH RESERVATIONS**，并纠正了报告中的事实误差：

- 星门源资产/实例化场景的两个三角面口径（84,960 vs 369,832）；
- C 源文件实际为 **15 个**（8 个顶层 + 7 个 `src/skills/`），前阶段基线误写 14；
- 前端一级 JS 实际为 **14 个**，不是 17；
- `CHECK(...)` 调用为 **67 次**（宏定义另计）；
- 归档单翼星门 `stargate_wing_user.glb` 为 **53,367** 顶点（Blender 导入清理后可显示 53,347，属导入器口径差异）；
- 实机/离线包围盒的测量空间不同，已在设计规范中统一采用 glTF POSITION 局部跨度，未计节点矩阵；
- 技术报告已由原执行 Agent 追加「L1 更正记录」，并修正环境报告中的 Gemini CLI 状态（已安装但未登录、ORCA worker 不可用）。

仍保留的一项低优先级取证差异：星门实例化「顶点累加」在不同脚本中有不同口径；**该数字有争议且未被用于预算**，正式预算以「84,960 源三角面 / 369,832 场景三角面」为准。

完整复核见 [PHASE1_L1_CROSS_REVIEW.md](production/qa/PHASE1_L1_CROSS_REVIEW.md)。QA 清单见 [QA_CHECKLIST.md](production/qa/QA_CHECKLIST.md)。

---

## 8. 剩余风险与未决项

| 风险 / 缺口 | 级别 | 当前处置 |
|---|---|---|
| Gate 1 尚未审批 | 流程阻断 | 不启动样片，不启动全片；等待用户明确决定 |
| 无配乐、无 VO；片头无声 | 高（内容） | Astra 已定 15 秒原创工作曲与声音结构；样片阶段制作并实际审听 |
| 无 V37–V40 实机战斗/穿门录像 | 高（素材） | 样片按帧表从原生运行时逐帧采集；全片需真实对局素材 |
| 无头浏览器默认走 Intel 核显 | 中 | 用确定性逐帧抓取；如需实时录制，需用户允许更改 Windows 图形 GPU 绑定 |
| 空闲 RAM 仅约 2.1 GB；VRAM 8 GB | 中 | 单作业串行；执行 RAM/VRAM 启动门与停止门；1080p 实际帧时待校准 |
| 1080p Cycles 帧时未测 | 中 | 先 960×540 小样/短段压测，再分批渲染；预算与止损条件已写入渲染规格 |
| 中文字体未随库提供，SFX 来源授权需核对 | 中 | 交付前锁字体与字形图；登记 SFX 来源与使用依据 |
| Remotion 依赖缺失 | 低（样片） | 样片按 Astra 规格不依赖 Remotion；若全片要用须另行 `npm ci` 评估 |
| Persistent 模式不可用（ORCA worker） | 中（流程） | 使用 ORCA Run、落盘文档与 Git 提交延续；不声称已有自动常驻 |
| Gemini CLI 未登录且个人版不再支持 | 中（Agent） | 研究与技术使用 Antigravity 的 Gemini 4 Neon；不将其算作可用 CLI worker |
| 技术文档旧偏差（端口/面数/18 技能等） | 低 | 已以源码与 L1 更正为准；成片文案不得使用旧数字 |
| `AGENTS.md` 在会话前已有修改 | 记录项 | 未纳入生产提交；保留原样 |

---

## 9. 下一步执行任务

### 立即（等待用户）

1. 审阅 [ASTRA_GATE1.html](production/astra/ASTRA_GATE1.html) / [ASTRA_CREATIVE_BRIEF.md](production/astra/ASTRA_CREATIVE_BRIEF.md) / [ASTRA_SHOT_DESIGN.md](production/astra/ASTRA_SHOT_DESIGN.md)。
2. 给出 Gate 1 明确批准或变更意见。

### Gate 1 通过后：仅样片

3. **Astra 继续直接负责核心实现，而不是退到审片位：** 编写 T01 Blender 场景/材质/灯光/相机脚本；定义 T02 穿门与 T03 训练回放的摄影机与时间表；亲自审核五肋亮点、盟友变敌的同位可读性、T04 字体与片尾。
4. **Antigravity 执行：** 隔离输出路径；验证设备/内存/源哈希；建立 T01 场景；建立 T02/T03 确定性采集与帧号–tick 日志；T04 本地排版；逐段试渲与错误修复。
5. **声音：** 制作 15 秒原创双声部工作曲与 5 肋/点火/激光/爆炸点；Astra 直接审听 A/B 与缺失应答；完成混音与响度/真峰值测量。
6. **QA：** 运行 L0/L1 清单；检查 450 帧、PTS、解码、色域标签、响度、音画偏差、黑位、可读性；Astra 做静音首看和最终艺术检查。
7. 向用户提交 **Gate 2** 样片版本、关键帧、事件/帧号表、音频分轨与 QA 报告。未获 Gate 2 明确批准，不制作剩余 45 秒或全片。

### Gate 2 通过后：全片（另行排期）

8. 先用真实标准局的连续录像证明「结盟收益 → 最后外敌消失 → 协议熔断」的完整因果，再定剪；训练演习只能在明确标识下使用，不得拼成不存在的因果。
9. 锁定 60 秒结构、完整原创配乐与分轨、所有素材的来源/授权台账；独立 QA + Astra 终审后交用户。
10. 发布、付费云、购买外部素材、修改原游戏源码与 Git 提交均另行取得授权。

---

## 10. 交付物索引

### 核心报告

- [THE_EMPIRE_ASTRA_PRODUCTION_SYSTEM_REPORT.md](THE_EMPIRE_ASTRA_PRODUCTION_SYSTEM_REPORT.md)（本文件）
- [production/orca/TEAM.md](production/orca/TEAM.md)
- [production/coordination/PHASE1_EXECUTION_LOG.md](production/coordination/PHASE1_EXECUTION_LOG.md)

### Phase 1 研究

- [production/research/GAME_BIBLE.md](production/research/GAME_BIBLE.md)
- [production/research/GAME_ASSET_INVENTORY.md](production/research/GAME_ASSET_INVENTORY.md)
- [production/research/VISUAL_REFERENCE_REPORT.md](production/research/VISUAL_REFERENCE_REPORT.md)
- `production/research/extracted_frames/`（13 张片头抽帧）

### 技术审计

- [production/technical/TECHNICAL_ENVIRONMENT_REPORT.md](production/technical/TECHNICAL_ENVIRONMENT_REPORT.md)
- [production/technical/3D_PIPELINE_REPORT.md](production/technical/3D_PIPELINE_REPORT.md)
- [production/technical/GPU_COMPATIBILITY_REPORT.md](production/technical/GPU_COMPATIBILITY_REPORT.md)

### 独立 QA

- [production/qa/BASELINE_QA_REPORT.md](production/qa/BASELINE_QA_REPORT.md)
- [production/qa/PHASE1_L1_CROSS_REVIEW.md](production/qa/PHASE1_L1_CROSS_REVIEW.md)
- [production/qa/QA_CHECKLIST.md](production/qa/QA_CHECKLIST.md)
- `production/qa/qa_l0_results.json`、`glb_scan.json`、`ref_check.json` 及证据 frame/clip

### Astra Phase 2（核心创作规范）

- [ASTRA_CREATIVE_BRIEF.md](production/astra/ASTRA_CREATIVE_BRIEF.md)
- [ASTRA_ART_DIRECTION.md](production/astra/ASTRA_ART_DIRECTION.md)
- [ASTRA_CINEMATOGRAPHY_GUIDE.md](production/astra/ASTRA_CINEMATOGRAPHY_GUIDE.md)
- [ASTRA_3D_ASSET_DESIGN.md](production/astra/ASTRA_3D_ASSET_DESIGN.md)
- [ASTRA_LIGHTING_AND_MATERIAL_GUIDE.md](production/astra/ASTRA_LIGHTING_AND_MATERIAL_GUIDE.md)
- [ASTRA_MUSIC_DIRECTION.md](production/astra/ASTRA_MUSIC_DIRECTION.md)
- [ASTRA_SHOT_DESIGN.md](production/astra/ASTRA_SHOT_DESIGN.md)
- [ASTRA_RENDERING_SPEC.md](production/astra/ASTRA_RENDERING_SPEC.md)
- [ASTRA_PRODUCTION_PLAN.md](production/astra/ASTRA_PRODUCTION_PLAN.md)
- [ASTRA_CAPABILITY_AUDIT.md](production/astra/ASTRA_CAPABILITY_AUDIT.md)
- [ASTRA_GATE1.html](production/astra/ASTRA_GATE1.html)（Gate 1 审阅板）
- [shot_manifest.json](production/astra/shot_manifest.json)（S15-v01 只读设计时间表，尚未授权执行）

### 编排与任务定义

- [production/orca/tasks/](production/orca/tasks/) 中的研究、技术、QA、更正与 Astra 任务说明
- [production/orca/](production/orca/) 中的派发回执与运行时记录

---

## 11. 结论

Phase 1 的 ORCA 多 Agent 审计与研究已经结束，Phase 2 也由 **GPT-6.3 Astra 亲自完成了核心创意、视听、3D 与样片技术规范**。系统已经具备进入样片阶段的组织、环境、资产、质量与审批基础。

**现在唯一正确的停点，是用户 Gate 1。**  
未获批准前，不渲染样片、不制作全片；批准后也只制作并审看一支 15 秒完整带声样片，Gate 2 通过后才进入 60 秒全片。
