# 《帝国余烬：暗林法则》现有视听与 3D 资产清查清单（GAME ASSET INVENTORY）

> **阶段定位**：Phase 1 — 资产现状与来源审计（不替 Phase 2 做最终艺术选型）  
> **核查基线**：`C:\Users\35596\Desktop\THE_EMPIRE_Main`，分支 `feat/v40-training`（commit `2a43d80`）  
> **计量方式**：全部字节数、GLB 网格/三角面/内嵌贴图、图像像素尺寸与视频/音频流参数均经本地 Python 二进制解析、`ffprobe` 及 `ffmpeg volumedetect` 实测。

---

## 一、工作区现存可用资产全览（`HEAD / feat/v40-training`）

### 1.1 3D 模型资产（`.glb`）

#### A. 运行时主资产（`frontend/models/` — 当前 V40 实机加载）

| 路径 | 字节数 | SHA-256 前 16 位 | 网格 / 节点 / 顶点 / 三角面 | 内嵌贴图与尺寸 | 局部包围盒 `(X,Y,Z)` | 文档记载用途与来源 |
|---|---:|---|---|---|---|---|
| `frontend/models/gate_v37.glb` | `13,450,172` | `da985f64726c1158` | 7 meshes / 28 nodes / 161,070 verts / **84,960 tris** / 15 mats / 0 anims | 3× PNG (`1024×1024` rgb24): `ferrite`, `alloy`, `milling` | `[9.756, 9.273, 10.846]` | V37–V40 主界面与穿门双门星门；为外部交付 `星门_完整交付.zip` 中 `星门_双门.glb` 原样副本，含左右对称 5 组 `Induction arch 01–05`（`V37.md:23`, `frontend/transit.js:18-43`）。 |
| `frontend/models/flagship_hero.glb` | `5,618,668` | `8f0ee8ac49875e1b` | 1 mesh / 2 nodes / 19,646 verts / **23,999 tris** / 1 mat / 0 anims | 3× `2048×2048`: `NormalGL`(PNG), `Color`(JPEG), `ORM`(JPEG) | `[0.457, 0.389, 1.002]` | 玩家主力旗舰底层船体；Tripo3D 图生 3D + Blender 减面归中（节点含 `tripo_node_` 与 `THE_EMPIRE_SHIP_ROOT`），运行时由 `frontend/shipyard.js` 追加外甲、天线、编号 `01` 与 4 组体积离子尾焰。符合 `≤ 25,000` 面预算。 |
| `frontend/models/escort_hero.glb` | `4,519,268` | `98c1185309c1cda0` | 1 mesh / 2 nodes / 12,166 verts / **13,886 tris** / 1 mat / 0 anims | 3× `2048×2048`: `NormalGL`(PNG), `Color`(JPEG), `ORM`(JPEG) | `[0.908, 0.204, 1.000]` | 护航编队（开场 3 艘）、同盟舰队与己方召唤单位（无人机/诱饵舰）船体；Tripo3D + Blender 后处理（`shipyard.js` 追加外甲与编号 `23`）。**注：实测 13,886 面，高于 `PIPELINE.md:14` 所写护卫舰 `≤ 8,000` 面标准。** |
| `frontend/models/enemy_cruiser.glb` | `5,475,920` | `12903cb779b98562` | 1 mesh / 2 nodes / 19,525 verts / **24,000 tris** / 1 mat / 0 anims | 3× `2048×2048`: `NormalGL`(PNG), `Color`(JPEG), `ORM`(JPEG) | `[0.446, 0.307, 1.001]` | 敌对 AI 战巡与敌方召唤飞行单位船体；Tripo3D + Blender 后处理（`shipyard.js` 追加外甲、橙红舷灯与编号 `59`）。 |

#### B. 历史归档 3D 模型（`archive/models/` — 当前 V40 未加载，可供宣传片复用评估）

| 路径 | 字节数 | SHA-256 前 16 位 | 网格 / 节点 / 顶点 / 三角面 | 内嵌贴图与尺寸 | 局部包围盒 `(X,Y,Z)` | 文档记载用途与来源 |
|---|---:|---|---|---|---|---|
| `archive/models/stargate_wing_user.glb` | `10,953,800` | `121e2918c55f7172` | 1 mesh / 1 node / 53,367 verts / **49,034 tris** / 1 mat | 3× JPEG (`4096×4096` yuvj420p) | `[0.857, 0.915, 1.184]` | v35 使用的用户单翼方形隧道星门高模（前端曾左右 `0°/180°` 对称拼装，`archive/00_READ_ME_FIRST_HANDOVER.md:51`）。拥有 4K 贴图。 |
| `archive/models/stargate_hero.glb` | `5,142,452` | `f9dd6c69b402a166` | 2 meshes / 2 nodes (`Left`/`Right`) / 28,398 verts / **30,132 tris** / 1 mat | 3× `2048×2048`: `NormalGL`(PNG), `Color`(JPEG), `ORM`(JPEG) | `[24.000, 10.564, 10.584]` | 由 `scripts/assemble_mirrored_stargate.py` 从 Tripo3D 左翼镜像装配的双钳工业星门（早期版本，现归档）。 |
| `archive/models/title_empire_strokes.glb` | `1,181,652` | `7e684ece17bc2450` | 29 meshes / 29 nodes (`stroke_01`..`29`) / 29,377 verts / **44,344 tris** / 1 mat (`title_titanium`) | 无内嵌贴图 | `[0.788, 0.731, 0.312]` | 早期 3D 金属分笔画 `THE EMPIRE` 标题模型（含 29 个独立笔画网格，可供宣传片 3D 片名动画参考或复用）。 |

---

### 1.2 图像、贴图与视觉参考文件（工作区现存）

| 路径 | 类型 | 字节数 | 分辨率与色彩格式 | 文档记载用途 |
|---|---|---:|---|---|
| `frontend/assets/veil.jpg` | JPEG 天幕贴图 | `261,109` | `1774 × 887` (2:1), `yuvj444p` | V37–V40 深空穹顶分子尘带底图，用于 `frontend/firmament.js:37-62` 球面着色器混合（`V37.md:31-33` 附原始生成提示词）。 |
| `handover_references/01_golden_tone_reference_v29.jpg` | JPEG 参考帧 | `83,413` | `1920 × 1080` (16:9), `yuvj420p` | v29 主界面实机截帧，交接文档标注为「用户最认可的色调、曝光、黑位与厚重感黄金基准图」（`archive/00_READ_ME_FIRST_HANDOVER.md:63`）。 |
| `handover_references/02_current_3d_idle_v35.png` | PNG 参考帧 | `403,244` | `1024 × 640` (16:10), `rgb24` | v35 全程真 3D 方形隧道星门（`stargate_wing_user.glb`）待机实机截图（`archive/00_READ_ME_FIRST_HANDOVER.md:64`）。 |
| `handover_references/03_current_3d_overhead_flythrough.png` | PNG 参考帧 | `564,207` | `1024 × 640` (16:10), `rgb24` | v35 点击开始游戏后镜头上拉俯视双门三纵梁并切入旧 2D 六边形战场的截图（`archive/00_READ_ME_FIRST_HANDOVER.md:65`）。 |

*注：工作区中还包含 `frontend/index.html:7` 内联 SVG Favicon（双 C 形星门图标，`#010104` 底、`#c0c3e7` 线条）以及 `frontend/cockpit.js:55-77` 中 21 个 SVG 技能图标矢量路径（`viewBox="0 0 32 32"`）。*

---

### 1.3 程序化 3D/Shader 视觉资产（无外部贴图文件，实时渲染于 Three.js `0.170.0`）

| 源码位置 | 生成内容 | 关键技术特征（可供实机录屏或复用至宣传片渲染） |
|---|---|---|
| `frontend/orbital_bodies.js` | 6 类程序化写实行星 + 大气散射壳 + 行星环（带本影投影）+ 实例化小行星带 | 64³ 3D 噪声 `Data3DTexture` 驱动地形/大陆/海洋/雪线/云层/城市夜灯/火山裂隙；涵盖 14 颗战术行星与 3 颗背景巨型天体。 |
| `frontend/firmament.js` | 43,600 颗恒星点云 + 暖色恒星/水平宽银幕耀斑 + 1300 块视差岩石带 + 1500 条跃迁速度尘线 | 与 `veil.jpg` 天幕协同构成 V37–V40 深空环境。 |
| `frontend/shipyard.js` | 舰体分面装甲/散热肋/传感桅杆/编号铭牌 + GLSL 面板接缝/铆钉/划痕 + 12 步光线步进体积离子尾焰 | 叠加在 3 个 Tripo3D 舰船 GLB 之上，赋予统一样式与受击红闪反馈。 |
| `frontend/squadrons.js` | 遗迹晶体装置（八面体 + 双环 + 三天线）与侦察信标/轨道炮台平台 | 主动青蓝 / 被动琥珀金，动态自转呼吸。 |
| `frontend/battle_effects.js` | 蓝白主炮光束、金白远程穿透光矛、脉冲震荡波、蜂窝护盾（含定向受击波纹）、电子干扰环、广域雷达扫描扇区、短距跃迁残影、入侵光束、1300 粒子火花/爆裂系统 | 全部 GLSL 局部自发光着色器，V39 起支持 1080p 原生直采样。 |

---

### 1.4 字体资产（`frontend/assets/fonts/`）

| 路径 | 类型 | 字节数 | 文档/CSS 用途 |
|---|---|---:|---|
| `frontend/assets/fonts/cinzel-400.woff2` | WOFF2 衬线字体 | `14,128` | `Cinzel` 400 常规字重，用于主界面 `THE EMPIRE` 碑铭主标题（`frontend/title_screen.css:6-12,193`）。 |
| `frontend/assets/fonts/syncopate-700.woff2` | WOFF2 宽距科幻无衬线 | `17,432` | `Syncopate` 700 粗体，声明于 `frontend/title_screen.css:14-20`（用于英文副标/FUI 标识）。 |

*注：中文字体与等宽遥测字体未随包自带字体文件，前端回退至系统字体 `"Microsoft YaHei UI"`、`"Cascadia Mono"`、`"Consolas"`（`frontend/tactical.js:9-10`, `frontend/title_screen.css:135`）。*

---

### 1.5 音效与音频资产（`frontend/assets/sfx/`）

全部 5 条 MP3 均为 **44.1 kHz / Stereo（双声道） / ~128–135 kbps**（`Lavf63.1.102` 编码），`frontend/sfx.js:2` 标注为 ElevenLabs SFX V3 资源驱动：

| 路径 | 字节数 | 时长 | 实测平均电平 / 峰值电平 | `sfx.js` 音量与冷却 | 文档/代码触发用途 |
|---|---:|---:|---|---|---|
| `frontend/assets/sfx/engine_ignite.mp3` | `40,585` | `2.48s` | mean `-17.0 dB` / max `-1.2 dB` | vol `0.72`, cd `800ms` | 点击「开始游戏 / 新手教程」舰队引擎点火与穿门（`title_fleet_3d.js:175`）。 |
| `frontend/assets/sfx/alert_protocol.mp3` | `36,405` | `2.20s` | mean `-15.8 dB` / max `-1.5 dB` | vol `0.75`, cd `1500ms` | 触发《零号皇权协定》强制解除同盟（`game_client.js:336`）。 |
| `frontend/assets/sfx/explosion.mp3` | `33,061` | `2.00s` | mean `-17.5 dB` / max `-2.3 dB` | vol `0.65`, cd `260ms` | 任意舰队阵亡事件 `EVT_DEATH`（`game_client.js:349`）。 |
| `frontend/assets/sfx/shield_on.mp3` | `23,030` | `1.36s` | mean `-21.1 dB` / max `-2.8 dB` | vol `0.55`, cd `350ms` | 玩家释放 2 号/8 号护盾或护盾值跃升（`game_client.js:355,364`）。 |
| `frontend/assets/sfx/laser_fire.mp3` | `20,105` | `1.20s` | mean `-28.7 dB` / max `-9.5 dB` | vol `0.28`, cd `420ms` | 玩家持续发射主激光（`game_client.js:368`）。电平显著偏低（-28.7 dB）。 |

---

### 1.6 视频资产与宣传片工程（工作区现存）

| 路径 | 类型 | 字节数 | 实测技术规格 | 用途与现状 |
|---|---|---:|---|---|
| `the_empire_title_intro_10s.mp4` | MP4 (H.264 High@L4.0) | `3,480,960` | `1920 × 1080`, `30.00 fps`, `300 frames`, `10.00s`, `yuvj420p` (PC range, `bt470bg`), `2.78 Mbps`, **仅 1 条视频流、无音轨** | v29 主界面开场动画 + 待机录屏参考片（`archive/00_READ_ME_FIRST_HANDOVER.md:62`）。详尽逐帧视觉分析见 `VISUAL_REFERENCE_REPORT.md`。 |
| `trailer/`（`package.json`, `src/Root.tsx`, `src/Composition.tsx` 等） | Remotion 4.0.549 + React 19.3.1 + TS 5.9.3 | 工程脚手架（无 `node_modules/`） | 默认占位：`MyComp`, `1280×720`, `30 fps`, `60 frames (2s)`, 组件返回 `null` | 宣传片空白初始脚手架，尚未编写任何场景组件、未安装 `node_modules`（`archive/00_READ_ME_FIRST_HANDOVER.md:58`, `trailer/src/Composition.tsx:9-25`）。 |

---

### 1.7 资产制作与管线脚本（`scripts/`）

| 路径 | 字节数 | 功能与依赖 |
|---|---:|---|
| `scripts/gen_3d_ship.py` | `12,189` | Tripo3D (`v2.5-20250123`) / Meshy 图生 3D API 上传与下载脚本，后接 Blender 自动优化。 |
| `scripts/optimize_3d_ship_blender.py` | `8,137` | Blender 自动化减面（默认旗舰 25,000 / 护卫 8,000）、原点居中、`-Z` 舰首对齐与暗黑金属 HSV 校准（Value=0.62）。 |
| `scripts/assemble_mirrored_stargate.py` | `8,193` | Blender 将单翼星门减面、旋转 `270°` 并沿 `X=0` 镜像装配为 `stargate_hero.glb`。 |
| `scripts/build_escort_glb.py` | `6,701` | Blender 纯代码硬表面生成前掠翼护卫舰模型脚本（历史备用方案）。 |
| `scripts/render_ship_topdown_blender.py` | `4,657` | Blender EEVEE/Cycles 正交顶视渲染 512×512 RGBA 战舰贴图脚本（供旧 2D 渲染器使用）。 |

---

## 二、Git 历史标签中可追溯但不在当前工作区的资产

仓库存在 4 条本地分支（`main`、`feat/v38-deep-space`、`feat/v39-clarity`、当前 `feat/v40-training`）与 3 个里程碑标签（`README.md:46-54`）：
- `v0.1-stargate-ui`：早期星门开场 UI 与 Tripo3D 实机舰队里程碑（含 `public/models/` 副本与旧 2D 资产）。
- `v37-original`：原始 V37 交接快照（140 文件），包含在 `v37-main` 精简时移出工作区的 25 个历史前端文件。
- `v37-main`：整理后的工作基线（76 个游戏依赖文件）。

以下视觉/字体/视频资产**当前工作区（`HEAD`）不存在**，但仍完整保存在 `v37-original` 标签内（可通过 `git show v37-original:<path>` 检出，仅供历史溯源与素材评估）：

| 历史标签路径（`v37-original:`） | 类型 | 字节数 | 实测尺寸 / 时长 | 原历史用途 |
|---|---|---:|---|---|
| `frontend/assets/planets/planet_barren_moon.jpg` | JPEG 星球图 | `641,559` | `1024 × 1024` | v35 旧 2D 战场荒芜月球贴图 |
| `frontend/assets/planets/planet_emerald_toxic.jpg` | JPEG 星球图 | `539,352` | `1024 × 1024` | v35 旧 2D 战场翠绿毒雾行星贴图 |
| `frontend/assets/planets/planet_gas_amber.jpg` | JPEG 星球图 | `465,696` | `1024 × 1024` | v35 旧 2D 战场琥珀气态行星贴图 |
| `frontend/assets/planets/planet_ice_giant.jpg` | JPEG 星球图 | `593,798` | `1024 × 1024` | v35 旧 2D 战场冰巨星贴图 |
| `frontend/assets/planets/planet_violet_citadel.jpg` | JPEG 星球图 | `688,720` | `1024 × 1024` | v35 旧 2D 战场紫晶要塞行星贴图 |
| `frontend/assets/planets/planet_volcanic.jpg` | JPEG 星球图 | `667,814` | `1024 × 1024` | v35 旧 2D 战场火山岩浆行星贴图 |
| `frontend/assets/ship_player.png` | PNG RGBA | `145,814` | `512 × 512` (RGBA) | Blender 烘焙玩家旗舰顶视图 |
| `frontend/assets/ship_ally.png` | PNG RGBA | `183,388` | `512 × 512` (RGBA) | Blender 烘焙盟友舰顶视图 |
| `frontend/assets/ship_enemy.png` | PNG RGBA | `143,649` | `512 × 512` (RGBA) | Blender 烘焙敌舰顶视图 |
| `frontend/assets/title_bg.mp4` | MP4 视频+音频 | `6,155,530` | `1344 × 768`, `24 fps`, `5.17s` (H.264 9.31Mbps) + AAC 32kHz Stereo 191kbps (`mean -26.9 dB / max -12.8 dB`) | 早期动态循环标题背景视频（含低音量环境音轨，具体听感内容未人工试听核验） |
| `frontend/assets/stargate_clean_bg.jpg` | JPEG 背景图 | `611,627` | `1280 × 720` | 早期 2D 干净版星门背景（v29 风格来源之一） |
| `frontend/assets/title_bg.jpg` | JPEG 背景图 | `725,599` | `1344 × 756` | 早期标题静态背景 |
| `frontend/assets/galaxy_center_bg.jpg` | JPEG 背景图 | `567,203` | `1280 × 720` | 早期星门中央星系背景 |
| `frontend/assets/arena_nebula.jpg` | JPEG 背景图 | `488,942` | `1344 × 756` | 早期 2D 战场星云背景 |
| `frontend/assets/deep_milkyway_4k.jpg` | JPEG 背景图 | `587,239` | `1344 × 756` | 早期深空银河背景（注：文件名标 4K，实测仅 `1344×756`） |
| `frontend/assets/fonts/Cinzel-Regular.ttf` 及 `cinzel-500/700/900.woff2` | TTF / WOFF2 | `125,468` + `15,040`/`15,184`/`14,804` | 多字重 Cinzel | 早期 3D `TTFLoader` 与多字重排版用字体（现仅保留 `cinzel-400.woff2`） |

---

## 三、资产覆盖缺口与薄弱环节（Gap Analysis — 客观盘点）

1. **背景音乐（BGM）完全缺失**：工作区与 `v37-original` 均**不存在任何独立配乐文件**（仅历史标签 `title_bg.mp4` 带一条 5.15s 随片音轨）。`the_empire_title_intro_10s.mp4` 为纯无声视频。
2. **语音播报 / 旁白（VO）完全缺失**：尽管 `PIPELINE.md:43,73` 提及“帝国 AI 战术播报（Eleven v4）”，仓库内目前无任何语音音频文件或配音台本。
3. **音效覆盖面极窄且电平不均**：仅有 5 条短音效（总时长合计 9.24s），缺少：脉冲震荡波、短距跃迁、电子干扰、广域雷达扫描、轨道伏击、远程激光、指令劫持、星门穿行感应肋依次激活、舰船巡航/环境底噪、UI 点击/遥测提示音等。且 `laser_fire.mp3` 平均电平（`-28.7 dB`）明显低于其余四条（`-15.8` 至 `-21.1 dB`）。
4. **缺少预渲染 VFX 与高分辨率宣传片实机录屏素材**：`PIPELINE.md:72` 所列 `frontend/assets/vfx/` 目录不存在；仓库内除 10 秒旧版 v29 主界面录屏外，没有任何 V37–V40 实机战斗、穿门、技能、结盟或破盟的 1080p/4K 视频素材。
5. **3D 资产无骨架动画与受损形态**：全部 7 个 `.glb` 文件均含 `0` 条内置动画（`anims=0`），不含可动炮塔/展开结构/残骸解体网格；6 支舰队仅共享 3 套基础船体模型（玩家旗舰、护卫/盟友、敌方战巡），其余 4 支敌对舰队在模型几何轮廓上无独立变体。
6. **中文字体与宣传片工程依赖未就绪**：本地未捆绑中文字体文件（若在无特定系统字体的渲染环境中运行 Remotion 可能触发字体回退）；`trailer/` 目录下未安装 `node_modules`，且 Remotion 组合目前为 `1280×720 / 2s` 空白占位。
7. **2D 贴图分辨率不均**：若计划复查历史标签中的背景图，其分辨率多为 `1280×720` 或 `1344×756`（低于 1080p），而 `frontend/assets/veil.jpg` 为 `1774×887`（2:1 天球纹理）。相比之下，实时 Three.js 场景（`gate_v37.glb` + 2K PBR 舰船 + 程序化 GLSL 行星/光束）是当前画质上限最高的原生视觉来源。
