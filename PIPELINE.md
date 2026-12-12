# 《前端电影级视觉制作规范》（PIPELINE.md）

> **适用项目**：《帝国余烬：暗林法则》（*The Empire: Ember Protocol*）  
> **生效范围**：此后所有涉及前端画面、3D 资产、2D/PBR 贴图、粒子特效、音效语音、FUI 界面的迭代与改造任务，均必须严格遵守本规范的工具分工与验收标准，**杜绝代码硬拼低质几何体与纯色塑料材质**。

---

## 一、3D 资产铁律（AI 图生 3D + Blender 工业化后处理）

1. **严禁纯代码堆砌方块制作主角飞船**：
   - 主角旗舰、护卫舰、敌方战巡等核心高精度战舰，必须优先通过 **Tripo3D 图生 3D**（[scripts/gen_3d_ship.py](scripts/gen_3d_ship.py)）或外部高精度 `.glb` 获取；
   - 概念参考图由 `image-generator` / `fal-ai`（`FLUX.3 Klein`）在纯暗色中性背景上生成清晰 3/4 视角，禁止带星空/火焰/文字干扰重建。
2. **Blender 自动化 WebGL 优化与 PBR 校准**（`blender-mcp` / [scripts/optimize_3d_ship_blender.py](scripts/optimize_3d_ship_blender.py)）：
   - **面数预算**：主力旗舰 **≤ 25,000 三角面**，护卫舰 **≤ 8,000 三角面**（保留 UV 与 PBR 贴图）；
   - **坐标系与原点**：几何原点归中到包围盒中心，舰首统一对齐 glTF **`-Z` 轴**（`+Y` 朝上），并归一化舰体尺寸；
   - **暗黑金属材质校准**：压低过亮 AI 贴图（HSV Value ~`0.62` / 基色压暗至暗枪灰），校准金属度与粗糙度，确保与暗黑星门背景及统一主光源完全融合，杜绝“发白过曝”；
   - **双目录同步导出**：导出成品至 `public/models/` 与 `frontend/models/`，并可通过 [scripts/render_ship_topdown_blender.py](scripts/render_ship_topdown_blender.py) 烘焙 100% 同源的 512×512 透明顶视战舰贴图。
3. **无高精 3D 时的材质底线（严禁纯色塑料）**：
   - 若临时缺少外部高精度 3D 模型，必须先由 `image-generator` 生成无缝暗黑金属装甲贴图，再通过 Python（Pillow / OpenCV）派生 **Normal（法线）、Roughness（粗糙度）、Emissive（微缩舷窗自发光）** 全套 PBR 贴图后上色，严禁纯色单调塑料材质。

---

## 二、场景、背景与运镜铁律（Three.js 统一管线）

1. **统一渲染管线（Three.js 0.170.0）**：
   - 统一在 Three.js 0.170.0 中承载开场演出与 60° 伪 3D 实机战场视觉层；
   - 启用 `ACESFilmicToneMapping`（`SRGBColorSpace`）+ 高阈值选择性辉光（Selective `UnrealBloomPass`）+ 连续平滑宽银幕光晕（Anamorphic Shader，禁止稀疏步长产生虚线点阵伪影）。
2. **深邃高对比宇宙背景与动态化**：
   - 压实黑位（`#010308` 基调），杜绝灰白发雾；
   - 背景与星球优先采用 **`image-generator` + `fal-ai` FLUX.3 Klein 精修**；需要微动循环视频背景时优先调用 **`fal-ai` MiniMax H3 Max** 无缝循环视频作为动态层；
   - 所有远景平面必须配备柔和边缘羽化 Shader，镜头移动时绝不露出硬直裁切边。
3. **一镜到底无缝上拉转场（严禁黑屏硬切）**：
   - 片头前景的 3D 舰队即为玩家本局实机舰队，禁止销毁重建；
   - 点击“开始游戏”必须执行连贯的单镜头运镜（点火 → 驶过 3D 星门 → 镜头持续平滑上拉至高俯角战术视角 → 战争迷雾传感器圆环展开 → 无缝接管实时操控），**严禁切黑屏或生硬跳转**。

---

## 三、特效、音效与 UI 铁律

1. **影视级大型特效（AE + FFmpeg 轻量化）**：
   - 旗舰爆裂冲击波、星环震荡波、零号协议战队解散警报等大型影视特效，优先调用 `after-effects-mcp` 渲染，再由 **FFmpeg** 压缩为轻量透明通道序列帧或 WebM 视频叠加播放。
2. **实录音效与帝国 AI 战术播报**：
   - 所有核心战斗音效（激光灼烧、护盾展开、引擎点火、舰体爆炸、协议警报）及帝国 AI 语音播报，优先调用 `fal-ai` 的 **ElevenLabs Sound Effects V3** 与 **Eleven v4** 生成实录音效，取代单调的 Web Audio 合成音。
3. **极简 1px 硬核科幻 FUI 审查**：
   - 任何界面或 HUD 改动前，必须先加载并对照 `design-taste-frontend`、`impeccable`、`ui-ux-pro-max` 技能规范审查；
   - 坚持去“弹窗感”的硬核科幻 FUI 美学：低透明磨砂底色（`rgba(10,16,28,0.28)`）、`1px` 极细冷灰高光边框、四角 L 形准星刻度、无框极细底部功能字，绝不使用廉价圆角渐变大按钮或厚重实心灰框。

---

## 四、验收与版本安全铁律

1. **Git 分支与敏感文件保护**：
   - 每次重大视觉或架构改动前，必须先从稳定主干切出独立实验分支（如 `git checkout -b feat/xxx`），验证无误后再合并回 `main` 并打里程碑标签；
   - 严格遵守 [.gitignore](.gitignore)，**严禁提交 `.env` / `.env.local` 密钥、编译产物（`*.dll` / `*.exe` / `*.o`）、`node_modules/`、未减面 `*_raw.glb` 或未压缩超大临时视频**；单文件超过 50MB 时必须先提醒并启用 Git LFS。
2. **交付前浏览器实机关键帧自检**：
   - 每次视觉或交互改动交付前，必须启动本地服务（`localhost:8765`）并调用 **`browser` 子代理**按目标分辨率（`1440×900`）截取核心关键帧逐帧核验：
     - 控制台与页面错误数必须为 **`0`**，关键 `.glb` / 贴图 / 脚本全部 HTTP `200`；
     - 核查深空黑位、中心星系/星门曝光、3D 舰船与背景光影一致性、文字对比度、运镜丝滑度与无黑屏闪切；
     - 验收完毕立即关闭临时后台服务，确保端口 `8765`/`8766` 与 `empire_core.dll` 释放干净。

---

## 五、工具分工速查表

| 环节 | 首选工具 / 脚本 | 交付物落盘位置 |
|---|---|---|
| 飞船 3D 原模 | Tripo3D（`scripts/gen_3d_ship.py`） | `public/models/*_raw.glb`（忽略） |
| 3D 减面 / 对齐 / 暗黑校准 | `blender-mcp` / `scripts/optimize_3d_ship_blender.py` | `public/models/*.glb` & `frontend/models/*.glb` |
| 同源顶视战舰贴图 | `scripts/render_ship_topdown_blender.py` | `frontend/assets/ship_*.png` |
| 深空星系 / 星球 / 精修去杂物 | `image-generator` + `fal-ai` (`FLUX.3 Klein`) | `frontend/assets/` & `frontend/assets/planets/` |
| 动态循环背景视频 | `fal-ai` (`MiniMax H3 Max`) | `frontend/assets/*.mp4` |
| 影视级大型特效 | `after-effects-mcp` + `FFmpeg` | `frontend/assets/vfx/` |
| 战斗音效 & AI 战术语音 | `fal-ai` (`ElevenLabs SFX V3` / `Eleven v4`) | `frontend/assets/sfx/` |
| 界面美学审查 | `design-taste-frontend` + `impeccable` + `ui-ux-pro-max` | `frontend/*.css` & `frontend/index.html` |
| 实机验收 | `browser` 子代理（`localhost:8765`） | 关键帧零报错、黑位/曝光自检通过 |
