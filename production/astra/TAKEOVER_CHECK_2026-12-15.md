# THE EMPIRE 宣传片接管核验

2026-12-15（北京时间） · Astra · S15-v01 · [Gate 1 审阅板](ASTRA_GATE1.html)

**已接管创意和技术决策。Gate 1 待用户决定，Gate 2 尚未送审。** 本记录只确认核验结果，不构成用户批准。未启动样片、全片、云服务或发布，未改游戏和原资产。

## 版本与权限

- 核验期间，`feat/v40-training` 的 HEAD 从 `5fa6cf1` 更新至 `b99dfb2`。后者仅收录 [交接说明](../HANDOFF.md)、[接管提示词](ASTRA_TAKEOVER_PROMPT.md)及聊天启动回执。写入本记录前，`git status -sb` 仅有原有的 `M AGENTS.md`，分支领先远端追踪分支一次提交。未代为提交或推送。
- `git diff --name-status 2a43d80..HEAD` 中仅见制作资料和根目录制作报告。相对 `a527c19`，Phase 2 十份文档、审阅板和[帧表](shot_manifest.json)均无改动。逐一检查帧表的 9 个不同资产路径及交接时 Astra 目录中 65 个不同本地引用，均存在。
- `orca status` 返回运行时和图均 ready，调用会话与交接回执相符。以当前会话为 `--from` 查询 `run_6be1492a0872` 的 `task-list` 和 `gate-list`，6 条完成，1 条失败，审批列表为空。失败原因见[执行日志](../coordination/PHASE1_EXECUTION_LOG.md)。帧表的 `execution_authorized` 和 `full_film_authorized` 均为 false。

## 独立核对与工具回归

1. 内部子代理 `manifest_check` 只读解析帧表，使用 PowerShell 的 `ConvertFrom-Json` 和 `Get-FileHash` 返回结果。主会话用 Python 独立复算，四段为 [0,60)、[60,210)、[210,360)、[360,450)，连续无重叠。30 fps 共 450 帧、15 秒，48 kHz 每声道 720,000 个采样。两边 SHA-256 一致，为 `3ad821362c9de926e1c77d06e1461aa421a388dbf9510f2751a8278241035b4e`。本次验证了任务派发、只读执行、回传与复核。未验证 Persistent、无人值守或外部生产协作。
2. 用 `view_image` 查看 [V29 原图](../../handover_references/01_golden_tone_reference_v29.jpg)，可见门心留黑、两侧冷光和底缘截断的旗舰。用本地 ffprobe 读取[旧片头](../../the_empire_title_intro_10s.mp4)的 PTS，再用 FFmpeg 按帧号从内存管道抽看。F000–005 有菜单，F006（0.200 秒）骤暗，1.500 秒字标尚在合拢，3.000 秒可读双语标题。共 300 帧，只有 H.264 视频流。未验证连续播放及带声同步。
3. Node REPL 以 `emitAudio` 回传 [engine_ignite.mp3](../../frontend/assets/sfx/engine_ignite.mp3) 原音，直接试听 2.48 秒。起音短而亮，随后低频推力衰减，尾部留空。本轮仅重听这一条。尚无工作曲或混音可审。
4. 版本查询得到 PowerShell 5.1、Python 3.15.2、Node 24.22.3、FFmpeg 9.1、Blender 5.3.1、ORCA 1.4.307。NVIDIA 查询得到 RTX 5060 Laptop，显存 8,151 MiB。可用 RAM 两次采样为 2,543 和 2,241 MiB，后者仅高于启动下限 193 MiB。开工前须重测。没有做 1080p 压测。

## 与实装对照

**T02**　直接解析四个在役 GLB。现行 [gate_v37.glb](../../frontend/models/gate_v37.glb) 源网格 7 份、84,960 个三角面，展开 26 个网格对象、369,832 个三角面。左右各五肋。按 [renderer.js](../../frontend/renderer.js) 的航行曲线和 [transit.js](../../frontend/transit.js) 的轴向偏移复算，预测过线帧为 F108、111、115、118、121。实拍发光峰值待查。

**T03**　使用 `python -B` 加载 [EmpireBridge](../../server/game_server.py)，核对现有 DLL 的 SHA-256 与帧表一致，确认标准模式。两次调用第 27 课，按帧表的输入区间以 1/60 秒固定步长推进到 tick 298，viewer 和 godView 均为 0。两次结果一致。未启动服务器或采集画面。

| 模拟步 | 设计帧 | 实测状态 |
|---|---|---|
| 124、125 | F272 取 124 | 三舰存活，本舰和预备舰同属同盟 0 |
| 126 | F273 | 存活编号变为 0、2，事件依次为 1、6，phase 变为 1，两舰同盟编号变为 −1，首槽技能为 1 |
| 140、158 | F280、F289 | 已停火，随后实际指向开始回转，角度为 0.045 rad |
| 270、298 | F345、F359 | 指向保持 2.525 rad，未再开火。预备舰在所有检查点均位于 (2280,1885) |

**试拍时需检查**　[客户端](../../frontend/game_client.js) 排除了训练中的正式局协议警报，但仍会触发击毁提示。事件列表保留历史，不能每帧重复触发声音。保留[训练标识](../../frontend/training.js)，检查击毁提示是否遮挡左下舰名。按[音乐设计](ASTRA_MUSIC_DIRECTION.md)区分五条库存音效和实际用音，五肋脉冲为待合成声音，训练段不加正式局警报。

下一步仅等待用户对墨黑冷钢与局部琥珀、现行 V40 双侧五肋方门连续穿越、T03「左下角的盟友」作出决定。批准范围限 S15-v01。按[渲染规格](ASTRA_RENDERING_SPEC.md)先做静帧和短段验证，通过后再铺帧。完整带声样片须另送 Gate 2。
