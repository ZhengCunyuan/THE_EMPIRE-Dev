# 《帝国余烬：暗林法则》3D 与宣传片生产管线审计报告（Phase 1）

- **审计角色**：Agent B / Technical Production Engineer（Antigravity）
- **核心原则**：优先复用本仓库现有 Three.js r170 实机运行时、GLB 资产与 Remotion 脚手架，给出最低风险、可复现的工程路线；**所有最终美学、镜头语言、色调、字体与节奏决策均保留给首席创意总监 Astra**。

---

## 1. 现有脚本与 GLB 资产实测审计

### 1.1 既有自动化脚本盘点（`scripts/`）

已逐一读取并核验 `scripts/` 目录下全部 5 个脚本：

| 脚本文件 | 定位与机制 | 现状与工程核查结论 |
|---|---|---|
| `scripts/gen_3d_ship.py` | 零依赖 Python 脚本：读取 `.env` 中 `TRIPO_API_KEY`/`MESHY_API_KEY` → 图生 3D → 调用 Blender 优化 | 逻辑完整，但根目录无 `.env`；内置 Blender 5.3 路径与本机一致 |
| `scripts/optimize_3d_ship_blender.py` | Blender 后台无头减面（`DECIMATE`）、原点居中、`-Z` 舰首对齐、`target_length=4.6`、暗黑金属 PBR 校准、双目录导出 | 可直接复用为资产质检/预处理基座；注意脚本目标之一 `public/models/` 在当前仓库并不存在 |
| `scripts/render_ship_topdown_blender.py` | Blender 正交顶视透明 PNG 烘焙（`AgX`，512×512），兼容 `BLENDER_EEVEE` / `CYCLES` | **发现 API 变化点**：Blender 5.3 中 `World.use_nodes = True` 已触发 `DeprecationWarning`（计划于 6.0 移除），且 EEVEE 引擎标识已定名为 `BLENDER_EEVEE` |
| `scripts/build_escort_glb.py` | Blender `bmesh` 程序化硬表面护卫舰生成脚本 | **仅为历史/备用脚本**：当前 `frontend/models/escort_hero.glb` 实际来自 Tripo3D 网格而非此脚本 |
| `scripts/assemble_mirrored_stargate.py` | 将单翼星门原始 GLB 减面并沿 `X=0` 镜像装配为 `stargate_hero.glb` | 对应历史模型 `archive/models/stargate_hero.glb`；当前实机已升级为更高精度的 `frontend/models/gate_v37.glb` |

### 1.2 Blender 5.3.1 实测 GLB 加载与拓扑盘点

使用 Blender 5.3.1 无头模式（`--background --factory-startup --python`）逐一导入 `frontend/models/` 全部 4 个在役模型与 `archive/models/` 全部 3 个归档模型，**全部 7 个 GLB 均 100% 零报错加载成功**：

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python <audit_probe.py>
```

| 文件路径 | 大小 | 导入耗时 | 唯一 Mesh / 场景 Obj | 顶点数（源资产） | 三角面数（源资产 / 实例化） | UV | 材质数 | 内嵌贴图（packed RGBA） | Blender 对象包围盒 (X,Y,Z) | 顶层节点 / 关键结构 |
|---|---:|---:|---:|---:|---:|---|---:|---|---|---|
| `frontend/models/flagship_hero.glb` | 5.62 MB | 1.047s（首载） | 1 / 2 | 19,646 | **23,999** | 有 | 1 | 3×`2048×2048` (Color/NormalGL/ORM) | `(2.099, 4.600, 1.784)` | `THE_EMPIRE_SHIP_ROOT`（Tripo3D 基底） |
| `frontend/models/escort_hero.glb` | 4.52 MB | 0.034s | 1 / 2 | 12,166 | **13,886** | 有 | 1 | 3×`2048×2048` (Color/NormalGL/ORM) | `(3.817, 4.200, 0.859)` | `THE_EMPIRE_SHIP_ROOT`（Tripo3D 基底） |
| `frontend/models/enemy_cruiser.glb` | 5.48 MB | 0.047s | 1 / 2 | 19,525 | **24,000** | 有 | 1 | 3×`2048×2048` (Color/NormalGL/ORM) | `(2.048, 4.600, 1.412)` | `THE_EMPIRE_SHIP_ROOT`（Tripo3D 基底） |
| `frontend/models/gate_v37.glb` | 13.45 MB | 0.397s | 7 唯一 Mesh（64 primitives）→ 26 Mesh 对象 / 28 节点 | **161,070** | **84,960**（源资产） / **369,832**（双门 26 对象实例化渲染） | 有 | 15 | 3×`1024×1024` (`alloy`/`ferrite`/`milling`) | `(22.708, 11.536, 9.273)` | `Port/Starboard \| Transit assembly`；7 个唯一 Mesh 实例化为 26 个场景对象，含 `Induction arch 01..05`（及 `.001`）与 `flux/line/glass/silver/ti/haze` 材质 |
| `archive/models/stargate_hero.glb` | 5.14 MB | 0.063s | 2 / 2 | 28,398 | 30,132 | 有 | 1 | 3×`2048×2048` | `(24.000, 10.584, 10.564)` | `Stargate_Wing_Left/Right`（旧版镜像星门） |
| `archive/models/stargate_wing_user.glb` | 10.95 MB | 0.108s | 1 / 1 | **53,367**（glTF 权威值；Blender 导入清理后 53,347） | 49,034 | 有 | 1 | 3×`4096×4096` | `(0.857, 1.184, 0.915)` | `Mesh_0`（旧版单翼源模） |
| `archive/models/title_empire_strokes.glb` | 1.18 MB | 0.092s | 29 / 29 | 29,377 | 44,344 | 有 | 1 | 无（`title_titanium`） | `(7.871, 0.312, 0.743)` | `stroke_01..stroke_29`（3D 标题笔画模型，可用于片头/片尾 3D 标题参考） |

> **口径说明（与资产清单及 QA 基线对齐）**：
> - **`gate_v37.glb` 源资产 vs 实例化场景**：文件内实际存储的唯一资产为 **7 个 Mesh / 64 primitives / 161,070 顶点 / 84,960 三角面**（glTF 解析与 Blender 唯一 Mesh datablock 探针完全一致）；导入后按左右双门实例化展开为 **26 个 Mesh 对象（共 28 个场景节点）/ 369,832 渲染三角面**。规划英雄镜头预算时，请以 **84,960 三角面** 计源资产规模、以 **369,832 三角面** 计完整双门实例化渲染负载。
> - **`stargate_wing_user.glb` 顶点数**：以 glTF `POSITION` accessor 权威计数 **53,367** 为准（Blender 5.3.1 导入后因顶点清理实测为 53,347）。
> - **包围盒空间基准**：上表「Blender 对象包围盒」反映 Blender 导入并应用节点变换与轴向转换后的对象/场景尺度；`GAME_ASSET_INVENTORY.md` 中记录的包围盒为 glTF `POSITION` accessor 局部跨度。跨文档引用资产固有尺寸时统一以 glTF 局部跨度为准。

### 1.3 实机前端着色与资产差异（极其关键的架构发现）

直接阅读 `frontend/renderer.js`、`frontend/shipyard.js`、`frontend/transit.js`、`frontend/lighting.js`、`frontend/firmament.js` 与 `frontend/orbital_bodies.js` 后，发现以下在规划 3D 管线时**绝不能忽略**的事实：

1. **实机战舰 ≠ 裸 GLB**：`frontend/shipyard.js` 导入 `flagship_hero.glb` / `escort_hero.glb` / `enemy_cruiser.glb` 后，仅将其作为底层 `'Hull substrate'`，并在运行时**覆盖其粗糙度/金属度、注入自定义 `hullFinish` 着色器**，同时额外叠加三层程序化资产：
   - `'Faceted cladding'`（由 `armorKit` 按截面参数生成的装甲包覆层与舷号贴片）；
   - `'Navigation and engine lights'`（航行灯/引擎尾灯）；
   - `'Ion exhaust'`（基于 12 步 Raymarching Shader 的动态体积离子尾焰）。
   → **工程推论**：若将三艘战舰裸 GLB 直接丢进 Blender 渲染，其视觉轮廓、装甲层次与尾焰会与实机产生明显出入；Blender 如用于战舰特写，必须配套材质重建/尾焰体积节点或只用于 Astra 指定的独立高精英雄镜头。
2. **实机星门驱动机制高度结构化**：`frontend/transit.js` 加载 `gate_v37.glb`（缩放 `23.5×`）后，按节点名正则 `Induction.*?arch.*?0([1-5])` 识别 5 级感应拱门，并针对 `flux/line/glass/silver/ti/haze` 6 类材质逐级驱动自发光脉冲 + `opticalGlow` 眩光精灵 + 移动点光源。由于这 7 个唯一 Mesh 经实例化展开的 26 个场景子网格对象和 15 个材质在 Blender 中完整保留，**`gate_v37.glb`（8.5 万面源资产，双门实例化后约 37 万三角面）非常适合在 Blender Cycles 中做电影级巨构特写与逐级点亮动画**。
3. **宇宙环境、星球与战斗特效全为 Three.js 程序化资产**：`orbital_bodies.js` 通过 `64³` `Data3DTexture` 实时计算多相星球地表/云层/大气/抗锯齿星环；`firmament.js` 生成 43,600 颗星点、1,300 个实例化小行星与 1,500 条高速星尘线；`battle_effects.js` 绘制蓝白主炮、金白远程激光与护盾击中反馈。**这些画面在 Three.js 运行时中已是成品，在 Blender 中从零重建成本极高且易偏离实机气质。**
4. **文档与现状的 Minor 偏差记录**：
   - `frontend/models/escort_hero.glb` 实际面数 `13,886`，超出 `PIPELINE.md` 的 `≤ 8,000` 建议值（但在 WebGL 与 Blender 中均无性能问题，审计阶段不改动原模型）。
   - 根目录不存在 `public/models/`，仅存在 `frontend/models/`。

---

## 2. 四条可行路线横向工程对比

| 维度 | 路线 A：现有 Three.js / WebGL2 运行时抓取 | 路线 B：Blender 5.3 + Python + Geometry Nodes + Cycles/EEVEE | 路线 C：Remotion 4.0.549 + FFmpeg 9.1 合成 | 路线 D：Unreal Engine Sequencer / MRQ |
|---|---|---|---|---|
| **本机可用性** | **立即可用**（`server/game_server.py` + `empire_core.dll` + Edge/Playwright Chromium WebGL2 实测通过） | **立即可用**（Blender 5.3.1 无头 Python、Geometry Nodes、Cycles OptiX/CUDA、EEVEE 全部实测通过） | **近立即可用**（脚手架已建，仅待审批后执行 `npm ci`；FFmpeg 9.1 + NVENC 已就绪） | **不可用（未安装）** |
| **资产复用率** | **100%**（直接复用战舰复合装甲/离子尾焰、程序化星球、星门 5 级脉冲、C 内核战斗、FUI 动效） | **中高**（7 个 GLB 100% 零报错导入；但 Three.js 程序化装甲/星球/激光需重写或仅做英雄特写） | **100% 承接上游素材**（整合 WebGL 实录片段 + Blender 渲染序列 + 字幕/FUI/音频） | **极低**（需重新导入材质、重建光照/特效/星球/Sequencer 工程） |
| **电影级画质上限** | 中高（实时光栅化 + ACES + 选择性 Bloom；近景反射/景深/全局光照受限于实时管线） | **极高**（Cycles OptiX 路径追踪、真实金属反射、物理景深、体积光/星尘 Geometry Nodes） | 负责后期调色/合成/排版/音画精准对齐（代码化时间轴，帧级可复现） | 高（但无本地环境支撑） |
| **硬件与磁盘风险** | 低（需注意无头浏览器默认走核显，建议改为固定步长抓取或绑定独显） | 中（8 GB VRAM + 2.14 GB 空闲 RAM 需严格控分辨率/贴图/采样与串行队列） | 低（仅 `node_modules` 占用约数百 MB；导出阶段可用 NVENC/libx264） | **高（阻断）**：安装需 40–80 GB，超出 D 盘剩余（37.25 GB）并压缩 C 盘至危险水位 |
| **自动化与可复现性** | 高（C 内核支持固定随机种子 `empire_create(seed)` 与单步 `empire_step`，可扩展无侵入式录屏钩子） | **极高**（全 `bpy` 脚本驱动，JSON 参数化输入，命令行批渲染） | **极高**（React/TS 代码驱动剪辑表与动画，Git 可完整 diff） | 低（二进制 `.uasset`/`.umap` 难做自动化 diff） |

---

## 3. 最低风险推荐路线：三层混合生产管线

**明确排除 Unreal Engine**（未安装、无磁盘冗余、资产重建成本过高）。

推荐采用 **「WebGL2 实机抓帧（主干） + Blender 5.3 Cycles OptiX（精选英雄镜头） + Remotion 4.0.549 / FFmpeg 9.1（总装合成）」** 的三层混合路线：

```mermaid
flowchart LR
  subgraph L1["Layer 1: 实机运行时层 (Three.js r170 + C 内核)"]
    G1["server/game_server.py + build/empire_core.dll"] --> G2["确定性镜控/观战/穿门实录 (只读挂载或独立录屏入口)"]
    G2 --> O1["1080p PNG 序列 / 高码率中间片"]
  end
  subgraph L2["Layer 2: 离线英雄镜头层 (Blender 5.3.1 CLI)"]
    B1["gate_v37.glb / flagship_hero.glb / title_empire_strokes.glb"] --> B2["Python + Geometry Nodes + Cycles OptiX (RTX 5060)"]
    B2 --> O2["16-bit PNG/EXR 序列 + Alpha/Z-Depth"]
  end
  subgraph L3["Layer 3: 总装合成层 (Remotion 4.0.549 + FFmpeg 9.1)"]
    O1 --> R1["Remotion 时间轴编排 + 字幕/FUI + 音效混音"]
    O2 --> R1
    A1["frontend/assets/sfx/*.mp3 + 后续配乐/VO"] --> R1
    R1 --> F1["FFmpeg 9.1 终版压制 (BT.709 / yuv420p / 审片版 & 母版)"]
  end
```

### 3.1 推荐理由（风险最低化）

1. **零重复造轮子**：实机最出彩的「星门一镜到底上拉转场」「60° 俯角战场激光与护盾碰撞」「程序化多相行星与 4.3 万星点」直接来自已调优的 V40 WebGL2 引擎，100% 忠实于实机体验，杜绝宣传片“货不对板”。
2. **精准补齐电影级高光**：仅将 **2–4 个关键英雄镜头**（例如 `gate_v37.glb` 巨构近景漫游——8.5 万面源资产、双门实例化后约 37 万三角面——舰队剪影/金属质感宏景、或 3D 金属标题 `title_empire_strokes.glb` 雕刻光影）交给 Blender 5.3 Cycles OptiX，在 8 GB VRAM 与单机时间预算内即可达到影院级质感。
3. **代码化剪辑与快速迭代**：Remotion 将镜头切点、变速、动态文字与音频轨道全部声明在 TypeScript 中，Astra 调整分镜节奏后只需改配置并重新渲染，无需手动拉非编时间轴（同时严格遵循 `PIPELINE.md` 的禁用 Adobe 约定）。

---

## 4. 镜头/渲染边界与资产流转规范（面向 Astra Phase 2）

> 说明：以下仅定义**工程能力边界与接口契约**，所有镜头数量、景别、光影风格、色彩基调与标题样式均由 **Astra** 在 Phase 2 最终决定。

### 4.1 渲染边界划分建议

| 镜头类型 | 推荐产出引擎 | 交付中间格式 | 色彩与空间约定 |
|---|---|---|---|
| 开场穿门一镜到底、行星群/星尘远景、实战混战/激光/迷雾观战 | Three.js r170（无头 Chromium 固定步长抓帧或高码率直录） | 无损 PNG 序列或 ProRes 422 / CRF 14 临时 MP4（1920×1080 @ 30/60fps） | sRGB（内置 ACESFilmicToneMapping） |
| 星门巨构特写、旗舰/巡洋舰电影级静/慢镜头、体积星尘/碎片、3D 金属片名 | Blender 5.3.1（Cycles OptiX + OptiX Denoiser；快速动态预览用 `BLENDER_EEVEE`） | 16-bit RGBA PNG（带透明通道）或 Multi-Layer EXR（1920×1080） | 统一使用 `AgX` 视图变换，输出线性 EXR 或 sRGB PNG 后在合成层统一匹配黑位 |
| 剪辑拼接、转场节奏、硬核科幻 FUI/中英文字幕、音画对齐、多平台成片 | Remotion 4.0.549 + FFmpeg 9.1 | 母版：ProRes 422 HQ / H.264 High CRF 16；审片版：1080p H.264 BT.709 | 显式写入 `-colorspace bt709 -color_primaries bt709 -color_trc bt709 -pix_fmt yuv420p` |

### 4.2 面向 Astra 的自动化接口契约（`shot_manifest.json`）

为了将 Astra 的创意分镜无损转化为自动渲染任务，建议 Phase 2 统一输出声明式镜头清单（存放于 `production/astra/` 或双方约定的 `production/pipeline/manifests/`），由技术侧渲染驱动脚本消费：

```json
{
  "manifest_version": "1.0",
  "project": "THE_EMPIRE_TRAILER",
  "fps": 30,
  "resolution": [1920, 1080],
  "shots": [
    {
      "shot_id": "S01_GATE_REVEAL",
      "engine": "blender_cycles_optix",
      "duration_sec": 4.0,
      "assets": ["frontend/models/gate_v37.glb"],
      "camera": {
        "lens_mm": 35,
        "keyframes": [
          {"frame": 1, "loc": [0, -18, 2.5], "look_at": [0, 0, 0]},
          {"frame": 120, "loc": [0, -6, 0.8], "look_at": [0, 8, 0]}
        ]
      },
      "render_profile": "hero_1080p_optix_64spp",
      "output_dir": "production/renders/S01_GATE_REVEAL/"
    },
    {
      "shot_id": "S04_BATTLE_SKIRMISH",
      "engine": "webgl_runtime_capture",
      "duration_sec": 5.0,
      "runtime_params": {
        "seed": 4192,
        "mode": "spectator",
        "hide_hud": true
      },
      "output_dir": "production/renders/S04_BATTLE_SKIRMISH/"
    }
  ]
}
```

- **对原有游戏的零侵入原则**：录制 WebGL 实机镜头时，不修改 `frontend/` 与 `src/` 既有游戏文件；如需隐藏 HUD 或注入固定镜头轨，可在录制启动器侧通过 Playwright `page.addInitScript()` / CSS 注入实现，保证主游戏源码 100% 干净。

---

## 5. 版本控制与目录治理规则

1. **原始游戏资产严格只读**：`src/`、`include/`、`server/`、`frontend/`、`archive/`、`scripts/` 与根目录 `*.bat` / `Makefile` 在宣传片制作期间只读引用，严禁直接覆盖或修改既有 `.glb` 与游戏代码。
2. **分支与目录隔离**：
   - 所有宣传片生产脚本、配置与文档集中放在 `production/` 下，按角色分权（`production/astra/`、`production/technical/`、`production/research/`、`production/qa/`、`production/pipeline/`）。
   - 渲染产物（PNG/EXR 序列、中间视频、缓存）统一落盘至 `production/renders/` 与 `production/cache/`，并在后续获得批准修改 `.gitignore` 时予以忽略（当前阶段遵循 Phase 1 约束不修改 `.gitignore`）。
3. **大文件红线（对齐 `PIPELINE.md`）**：
   - 严禁提交未压缩序列帧、临时渲染缓存、`*_raw.glb`、`node_modules/` 或 `.env` 密钥；
   - 任何拟入库交付成片若超过 `50 MB`，必须先经审批启用 Git LFS 或改为外部/发布目录归档。
4. **Blender 5.3 脚本兼容性规范**：
   - 严禁依赖 `PATH` 中的 `blender`，统一由配置变量 `EMPIRE_BLENDER_BIN` 指定（默认 `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`）；
   - 新编写的 Blender Python 脚本避免使用已弃用的 `World.use_nodes = True`，EEVEE 标识统一使用 `BLENDER_EEVEE`。

---

## 6. L1 更正记录（2026-12-15）

依据独立 QA 交叉审阅报告 [`production/qa/PHASE1_L1_CROSS_REVIEW.md`](../qa/PHASE1_L1_CROSS_REVIEW.md)，对本报告中以下事实口径完成更正（保留原始审计流程，未改动任何游戏或模型文件）：

1. **`gate_v37.glb` 源资产与实例化场景拆分（回应 L1 C1）**：
   - 将第 1.2 节主表由原先仅列实例化汇总数（`26 / 28`、`703,796` 顶点、`369,832` 三角面）更正为**同时明确标示存储源资产（7 唯一 Mesh / 64 primitives / 161,070 顶点 / 84,960 三角面）与双门实例化场景（26 Mesh 对象 / 28 节点 / 369,832 渲染三角面）**。
   - 移除主表中易与源资产混淆的 `703,796` 顶点口径，并将第 1.3 节与第 3.1 节的「37 万面硬表面模型 / 37 万面巨构」更正为「8.5 万面源资产，双门实例化后约 37 万三角面」。
   - *复核附注*：在只读核对中，按 26 个实例化节点对 7 个唯一 Mesh 顶点数加权求和（`Backbone×2 + Arm carrier×2 + Field frame×10 + Mantle×4 + Yoke×4 + Crown×2 + Auxiliary×2`）在 glTF JSON 与 Blender 5.3.1 均得 `703,796`（与 `369,832 / 84,960 ≈ 4.35×` 实例倍率一致），而 L1 报告中提及的 `373,376` 未能在 Blender 5.3.1 或 glTF 解析器中复现（`production/qa/blender_probe_gate.py` 仅计算唯一顶点数 `161,070`）。为避免向 Astra 输出易混淆的实例累加顶点数，本报告主表统一采用与 QA/资产清单一致的权威源资产顶点数 **`161,070`**，三角面数双列 **`84,960`（源资产） / `369,832`（实例化渲染）**。
2. **`stargate_wing_user.glb` 顶点数校准（回应 L1 C6）**：
   - 将第 1.2 节主表顶点数由 `53,347` 更正为权威 glTF `POSITION` accessor 计数 **`53,367`**，并注明 Blender 5.3.1 导入后因顶点清理实测为 `53,347`（差异 20 顶点，原系导入器口径差异而非手误）。
3. **包围盒空间基准标注（回应 L1 C5）**：
   - 明确第 1.2 节包围盒列为「Blender 对象包围盒」，并补充说明其与 `GAME_ASSET_INVENTORY.md` 中 glTF `POSITION` accessor 局部跨度的基准差异。
