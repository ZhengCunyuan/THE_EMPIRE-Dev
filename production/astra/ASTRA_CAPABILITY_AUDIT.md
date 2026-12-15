# Astra 能力核验与证据索引

2026-12-15 · Phase 2 · Windows 本机 · `feat/v40-training` @ `2a43d80`。结论限于本次工作进程。标为「实测」的项目由本次调用取得，「登记」只表示接口或配置可见，「设计」需以后验证。

## 1　身份、权限与持续工作

| 项目 | 证据与边界 |
|---|---|
| 模型与推理 | [派发回执](../orca/dispatch_astra_phase2.json) 的 agent / model / effort / mode 为 `codex / gpt-6.3-astra / ultra / structured`。只读筛选本机 `~/.codex/config.toml` 同样得到 `model="gpt-6.3-astra"`、`model_reasoning_effort="ultra"`。这是路由与配置证据，无法从会话独立鉴定后端权重或物理算力。 |
| 本地访问 | PowerShell 的 `Get-Location` 指向 `C:\Users\35596\Desktop\THE_EMPIRE_Main`。实测 Git、FFmpeg、ffprobe、Python、Node REPL、图像查看、视频工具、Blender 后台查询、NVIDIA 查询以及目录内文本写入。入场 `git status --short` 已有 `M AGENTS.md` 和 `?? production/`。本次仅新增 Astra 目录文件，未构建、开服、安装、提交或渲染镜头。 |
| 长任务 | `orca --version` 为 1.4.307。`orca agent models --agent codex --json` 实查该模型含 low / medium / high / xhigh / max / ultra / persistent，默认 ultra。本次未以 persistent 启动，未验证断线或重启恢复，不能承诺进程常驻。 |
| 编排 | 可见 Codex collaboration 的派发、传信与等待接口，Orca 帮助列出 worker-start、task-update、gate-create 等。实用过 task-update 和线程回复。任务要求独立工作，未启动任何子代理。按[执行记录](../coordination/PHASE1_EXECUTION_LOG.md)，Gemini CLI 派发因 notSignedIn 失败，实际研究与技术由 Antigravity / Gemini 4 Neon 完成。 |
| 自动化 | 登记可见 `automations_peek`、`automations_update`、goals 的 get/create/update 与本轮计时/等待接口。未创建目标、后台定时或审批，未验证无人值守执行。Node REPL 可保留本轮变量，不能代替进度文件和用户签批。 |

## 2　实际看见与听见的内容

- **静帧可读**。`view_image` 直接查看 [V29 原图](../../handover_references/01_golden_tone_reference_v29.jpg)。左右开口相向，中间保留暗隙，前导舰偏左，底缘截断旗舰，只有两翼的尾焰明显向外延伸。对看 [V35 待机](../../handover_references/02_current_3d_idle_v35.png) 与 [俯视](../../handover_references/03_current_3d_overhead_flythrough.png)，前者内壁直列灯更密、短焰更实，后者底部三梁和上部旧六边格同框。构图取前两者，战场取现行代码。
- **本地 MP4 可以直接交给 Video Understanding**。原片 [the_empire_title_intro_10s.mp4](../../the_empire_title_intro_10s.mp4) 经 `get_metadata` 返回 10 s、1920×1080、30 fps、`has_audio=false` 和有效引用。`video_view` 以 1 fps、短边 288 读 [0,10) 共 10 帧，30 fps、短边 180 读 [0,0.4) 共 12 帧，两次均无续页。0–5 帧已经有完整菜单，6 帧骤暗。1 s 中央出光，另以 `view_image` 核对 [1.5 s 抽帧](../research/extracted_frames/intro_t01p5s.png) 的离散笔画，2 s 字仍未合，3 s 已能读副标，后半段停在菜单。未见穿门。工具交付的是带时间戳的离散画面，未验证模型原生连续视频播放，也没有逐帧视觉核完全部 300 帧。
- **原片无声的证据**。独立 `ffprobe -show_entries stream=index,codec_type,codec_name,pix_fmt,color_range,color_space,color_transfer,color_primaries,r_frame_rate,nb_frames,duration` 仅有 0 号 H.264 视频流，300 帧，`yuvj420p / pc / bt470bg`。这里 bt470bg 是矩阵标签，原色和传递函数未报。无法用此文件测试插件的有声视频同步。
- **声音输入已打通**。Node 配置实见 `SKY_ENABLE_AUDIO=1`、`NODE_REPL_ENABLE_AUDIO=1` 与 `SKY_AUDIO_MODEL_ALLOWLIST=["gpt-6.3-astra"]`。进一步由 `node:fs/promises.readFile` 读原 MP3，`nodeRepl.emitAudio('data:audio/mpeg;base64,'+buf.toString('base64'))`，将工具返回的五个 `audio/mpeg` 块逐个交给 `audio(block)`。两批均能直接听辨，无转录过程。下表为本轮听感，响度数字另取 QA，未通过系统扬声器、监听室或手机复核。

| 原音 · 工具返回片长 | 直接听感 | 对剪辑的影响 |
|---|---|---|
| [engine_ignite](../../frontend/assets/sfx/engine_ignite.mp3) · 2.48 s | 先有擦过的亮噪，紧接着低沉推力，尾段空下来 | 保留起音，尾部给五道感应声让位 |
| [alert_protocol](../../frontend/assets/sfx/alert_protocol.mp3) · 2.20 s | 单次粗厚、持续的低音号鸣，断开后还有空间尾响 | 不串成多声蜂鸣，留给正式局 |
| [laser_fire](../../frontend/assets/sfx/laser_fire.mp3) · 1.20 s | 尖短、有刮擦感的瞬态，主体收得快 | 持续束另配窄底，避免循环连发错觉 |
| [shield_on](../../frontend/assets/sfx/shield_on.mp3) · 1.36 s | 高频气声裹着亮而薄的滑音 | 避开点火起音 |
| [explosion](../../frontend/assets/sfx/explosion.mp3) · 2.00 s | 低重的短撞击转入向远处散开的隆响 | 破盟处收尾，给瞄准转向留静区 |

本次没有音乐或 VO 文件可听，没有实测有声 MP4 的音画同步。仓库旧标签随片音轨不计作可用配乐。样片仍须按[试听规程](ASTRA_MUSIC_DIRECTION.md)复核编码回放。

## 3　独立复核，供后续复现

1. **设备与配置**。`nvidia-smi --query-gpu=name,memory.total,memory.used,driver_version --format=csv` 返回 RTX 5060 Laptop、8151 MiB、当时使用 95 MiB、616.56。另一次系统采样空闲 RAM 2,210,208 KiB。Blender 5.3.1 后台空场景分别设 OPTIX / CUDA 并 `refresh_devices()` 均枚举到该显卡，出现 HIP 库警告。实测可设 `scene.cycles.texture_limit_render='2048'`、OptiX 降噪、RGB_ALBEDO_NORMAL、64 spp 和 .375 快门。只核验参数与设备，未测 1080p 性能。FFmpeg 的 zscale 转换经 128×72 合成黑场空输出语法测试，未生成文件。
2. **星门争议**。直接读取 GLB JSON 的 primitive 索引数除三，再逐 node.mesh 计实例。另用 Blender `--background --factory-startup --disable-autoexec` 导入原件，对 `set(o.data for o in meshes)` 与逐对象分别求和 `len(m.loop_triangles)`。得 7 份数据、161,070 个去重口径顶点、84,960 个资产三角面，26 个 mesh 对象合计 369,832 个场景三角面。L1 所述实例顶点估值与两次复算不合，QA 脚本也未输出该项，已反馈协调者，预算不采用实例顶点数。逐项乘数见[资产表](ASTRA_3D_ASSET_DESIGN.md)。
3. **叙事可复现性**。Python `-B` 读取现有 `build/empire_core.dll`，SHA-256 `790FFE22171360B6EF25C1947DBF559F43ABD4C46FCB4CBC4E5FE87C6D1FBFFE`。经 `server.game_server.EmpireBridge` 仅在内存执行标准模式 `empire_train(27)` 与固定步进，viewer 0、godView 0，结束销毁状态。两遍均在 tick 126 出现死亡与解盟，补查 tick 125/126、269/270 证实事件界线与指向。只核验状态，没有采集游戏画面。逐步输入见[分镜](ASTRA_SHOT_DESIGN.md)。

## 4　设计交付自检

本机 Chromium 无头模式核看 1300 px 宽版和 390 px 窄版审批页，分别查看并肩、熔断、转向三种示意状态。只检查文档布局，无游戏渲染。FFmpeg 用 128×72、0.1 秒合成测试信号试验两种编码到空输出。审片过滤器省略输入矩阵时报 3074，显式指定输入和输出 709 后，ProRes/PCM 与 H.264/AAC 两条命令均返回 0。实际容器、回读画质和音画偏差留给 Gate 1 后的样片。

## 5　审读路径

从 [README](../../README.md)、[V37](../../V37.md)、[V38](../../V38.md)、[PIPELINE](../../PIPELINE.md) 及旧交接红线，沿 `run_v37.bat → build.bat → server/game_server.py → frontend/index.html` 核对。另读 C 内核、桥、视野、同盟、技能注册及继承，前端启动、穿门、舰体、天体、特效、训练、HUD、声音等实现和 `trailer/src/Composition.tsx`。具体决策附文件与函数。

| Phase 1 直接阅读材料 | 本轮采用方式 |
|---|---|
| [游戏考证](../research/GAME_BIBLE.md) · [资产](../research/GAME_ASSET_INVENTORY.md) · [视觉](../research/VISUAL_REFERENCE_REPORT.md) | 回到源码核对机制与镜头。外部作品段仅属既有研究，未引入外部镜头或素材。 |
| [环境](../technical/TECHNICAL_ENVIRONMENT_REPORT.md) · [3D](../technical/3D_PIPELINE_REPORT.md) · [GPU](../technical/GPU_COMPATIBILITY_REPORT.md) | 采用本机设备和串行限制，绕开空白 Remotion 模板。 |
| [基线](../qa/BASELINE_QA_REPORT.md) · [交叉复核](../qa/PHASE1_L1_CROSS_REVIEW.md) · [清单](../qa/QA_CHECKLIST.md) | 采纳两种面数口径及 L1 的 15 个 C 文件、7 个 skills C、14 个前端一级 JS、67 次断言、旧翼 53,367 顶点更正。QA 的 67/67 属前阶段记录。 |
