# 帝国余烬 · 暗林法则 | THE EMPIRE

> **AI / 协作者先读 [AI_GUIDE.md](AI_GUIDE.md)**（唯一总入口：当前状态、硬规则、省 token 读文件预算）。
> **最新影片 V4 最终版（164 s / 1080p24，2026-12-20；公开版 2026-12-21 已去片尾个人姓名/学号）**：`THE_EMPIRE_PROMO_1080p_V4_164s.mp4`（235 MB；SHA-256 `2B3A900C…75AD`；`production/final_film/V3_cut/deliver/`，GitHub Releases 同步发布）。V4 = 44 s V4 Aurora 片头 + 120 s V3 正片 + 164 s 交响配乐；片尾/源码/PPT 的团队署名为 **THE EMPIRE 项目组**。V3 120 s、V2 150 s、V1 180 s 保留为历史版本；V1 在 `production/final_film/deliver/`。
> 旧版规划、Astra、V1 制作中间体与重复文档已归档到 `archive/history_2026-12-18/`；本页只保留游戏当前入口。

当前开发目录为 THE_EMPIRE_Main，V40 训练与观战位于 `feat/v40-training`，V39 试验版位于 `feat/v39-clarity`，V38 位于 `feat/v38-deep-space`，`main` 保留 V37。**双击 [run_v37.bat](run_v37.bat)** 开始游戏。需要 GCC、Python 3 和支持 WebGL 2 的浏览器，游戏本身无需 npm。打开 [本机游戏](http://127.0.0.1:19765/)，WebSocket 使用 19766。旧目录的 V37 服务会占用相同端口，切换前先关闭旧启动窗口。

## V40 训练与观战

从主界面选择「新手教程」，按左上任务练习。下拉菜单可直接选课，可跳过、重练或按 Esc 返回。共 27 课，包括 6 课基础操作、12 种主动技能、8 种被动强化或补给和 1 场结业演习。每次切课重置训练区。退出时重新初始化正式对局。

正式对局阵亡后自动解除迷雾，按住鼠标左键拖动视野，滚轮缩放，点击星图定位。终局左上角显示胜者，仍可观察战场。重新开局恢复跟随与迷雾。

网页快照单独保存在同级目录 `THE_EMPIRE_Web_V40`。本仓库不读取、写入或发布网页目录。修改本地版不会更新网站。

## V39 画面与光束

战斗时使用单帧直接采样，在 1920×1080 下按原生像素渲染。3D 画面预算为 256 万像素，超过时仍会缩放。菜单与穿门保留辉光，进入战斗后改用局部光效。飞行插值缓冲约 33 毫秒。主炮为蓝白色，远程激光为金白色，保持 V38 的操作和 C 内核判定。

## 按任务定位

| 任务 | 先读这些文件 |
|---|---|
| 启动、操作和版本说明 | [V38.md](V38.md)、`run_v37.bat`、`build.bat` |
| C 语言四人分工 | `src/combat.c` 运动战斗、`vision.c` 视野、`skill.c` 资源技能、`alliance.c` 结盟。公共常量见 `include/game_types.h` |
| 技能及 AI | `src/skills/`、`src/core.c`、`src/bot.c` |
| 训练和观战 | `frontend/training.js`、`training.css`、`src/bridge_api.c` 的 empire_train、`game_client.js`、`renderer.js` 和 `cockpit.js` |
| 传输与输入 | `src/bridge_api.c` → `server/game_server.py` → `frontend/game_client.js` |
| 菜单、镜头和穿门 | `frontend/index.html`、`title_fleet_3d.js`、`title_screen.css`、`renderer.js`、`transit.js` |
| 舰船与场景 | `frontend/shipyard.js`、`squadrons.js`、`lighting.js`、`firmament.js`、`orbital_bodies.js` |
| 战斗、仪表与音效 | `frontend/battle_effects.js`、`tactical.js`、`cockpit.js`、`cockpit.css`、`style.css`、`sfx.js` |
| 美术方向 | [AI_GUIDE.md](AI_GUIDE.md) §7；`handover_references/` 中的 V29 色调图（旧 PIPELINE 已归档）。沿用禁用 Adobe 的约定，端口以 V37 为准 |
| 课程、资产与宣传片 | `开发指导与头文件速查手册/`、`scripts/`、`trailer/`，按需查看 |

正式玩法由 C 内核判定，Python 通过 ctypes 连接 DLL，Three.js 负责呈现。当前有 20 种技能和资源。课程资料中的早期数值及分工以实际源码为准。备用入口 `run_game.bat` 和 `run_demo.bat` 分别运行默认端口正式版与沙盒版。

## 检查和追溯

在本目录的 PowerShell 中运行。重新编译前关闭使用本仓库 DLL 的服务。

```powershell
.\build.bat
.\build\empire_cli.exe
git status --short
git log --oneline --decorate -5
git diff --stat v37-main..HEAD
```

| 标签 | 内容 |
|---|---|
| `v0.1-stargate-ui` | 从本机旧仓库导入的已提交里程碑。至原始 V37 之间没有逐次开发记录 |
| `v37-original` | 原交接包 140 个文件，排除自动生成的 DLL 和 EXE |
| `v37-main` | 整理后的工作基线，游戏启动、编译和前端依赖共 76 个文件 |

V37 工作版的 `frontend/` 只放当前使用或声明的 42 个文件。原版另外 28 个中，3 个历史模型保存在 `archive/models/`，其余 25 个及旧入口 `run_v36.bat` 可从原始标签找回。旧交接手册和旧 README 放在 `archive/`，其中的相对链接以原始目录为准。

查看历史文件可用 `git show v37-original:frontend/title_screen.js`。导出原始快照可用 `git archive --format=zip --output=../THE_EMPIRE_v37_original.zip v37-original`。仓库为本地独立副本，不会同步原目录。
