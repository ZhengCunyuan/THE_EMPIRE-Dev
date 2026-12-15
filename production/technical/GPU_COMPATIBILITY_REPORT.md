# 《帝国余烬：暗林法则》GPU 兼容性与算力调度报告（Phase 1）

- **审计角色**：Agent B / Technical Production Engineer（Antigravity）
- **审计范围**：本地 GPU 硬件/驱动/CUDA/OptiX 实测、Blender 5.3.1 Cycles 设备发现与有界基准测试、8 GB VRAM 工程约束、本地 vs 云端算力核查及统一渲染任务接口提案。
- **合规声明**：本次审计**未注册任何云账号、未接受计费协议、未启动付费实例、未打印或复制任何凭据/密钥**；所有渲染测试均限制在 `256×256`、`8 samples` 以内。

---

## 1. 本地 GPU 硬件、驱动与计算能力实测

### 1.1 实测命令与关键输出

```powershell
nvidia-smi
nvidia-smi --query-gpu=name,driver_version,memory.total,memory.free,memory.used,compute_cap,pcie.link.gen.current,pstate,power.limit --format=csv
```

关键观察结果：
- **GPU 型号**：`NVIDIA GeForce RTX 5060 Laptop GPU`（PCI Bus `00000000:01:00.0`，WDDM 模式）
- **架构与计算能力**：Blackwell 架构，**Compute Capability `12.0`（`sm_120`）**
- **显存容量（VRAM）**：总计 **`8151 MiB`（约 8 GB）**；空载实测占用 `123 MiB`，可用 `7777 MiB`
- **驱动与 CUDA UMD**：`NVIDIA-SMI 616.56` / KMD `616.56` / **CUDA UMD Version `13.4`**
- **功耗与热状态**：功耗上限 **`95W`**（空载 `3W`，`41°C`，`P8` 状态）
- **本地 CUDA Toolkit（`nvcc`）**：`NOT_FOUND_IN_PATH`（未安装独立 Toolkit，但 **Blender 5.3.1 与 FFmpeg 9.1 均自带预编译运行时内核，无需本地 `nvcc` 即可满血加速**）
- **视频硬件编码（FFmpeg 9.1 实测）**：`h264_nvenc`、`hevc_nvenc`、`av1_nvenc` 均已编译就绪。
- **双显卡调度注意**：本机显示器直接挂载在 `Intel(R) UHD Graphics`（`2560×1600 @ 240Hz`）上，RTX 5060 处于无显示输出（`Disp.A: Off`）的独立计算/渲染挂起态；这反而**利好 Blender Cycles**（日志确认 `Device has compute preemption or is not used for display`，不会抢占桌面显示显存），但会导致**无头浏览器 WebGL2 默认落入 Intel 核显**（已在环境报告第 5 节实证）。

---

## 2. Blender 5.3.1 Cycles 设备发现与有界渲染基准

### 2.1 设备发现实测

通过 Blender 5.3.1 无头脚本枚举 `bpy.context.preferences.addons["cycles"].preferences.compute_device_type` 并开启 `--debug-cycles` 验证：

| 后端类型 | Blender 5.3.1 发现状态 | 实测设备 ID / 关键日志 | 结论 |
|---|---|---|---|
| **OPTIX** | **完全支持（首选）** | `CUDA_NVIDIA GeForce RTX 5060 Laptop GPU_0000:01:00_OptiX`<br>预编译模块：`kernel_sm_120.cubin.zst` + `kernel_optix.ptx.zst`<br>支持硬件 RT 光追 BVH 与 **OptiX GPU 降噪** | **主渲染推荐后端** |
| **CUDA** | **完全支持（备选）** | `CUDA_NVIDIA GeForce RTX 5060 Laptop GPU_0000:01:00`<br>支持 **OpenImageDenoise（GPU）** | 兼容稳健，可作 OptiX 异常回退 |
| **CPU** | 支持 | `Intel Core i9-14900HX`（24C/32T） | 仅作极轻预览或回退，不建议用于高采样 1080p 序列 |
| **HIP** | 不可用 | `WARNING HIPEW initialization failed: Error opening HIP dynamic library` | 本机无 AMD GPU，预期内警告 |
| **ONEAPI** | 无可用 GPU | 枚举合法，但未发现 Intel Arc/Level Zero 设备 | 不可用 |
| **METAL** | 不可用 | Windows 平台无此枚举项 | 仅 macOS |

### 2.2 有界渲染基准测试（严格 ≤ 256×256，8 samples）

测试脚本以真实仓库模型为负载，在 `256×256`、`8 samples`、无自适应采样条件下执行：

#### 基准 A：`frontend/models/flagship_hero.glb`（23,999 三角面，3×2K PBR 贴图）

| 渲染后端 | 耗时（Wall） | 输出文件大小 | 渲染前 VRAM | 渲染后 VRAM | 备注 |
|---|---:|---:|---:|---:|---|
| Cycles `OPTIX`（首次冷启） | `0.898 s` | 79,077 B | 124 MiB | 124 MiB | 包含首次 OptiX 模块装载，进程内瞬态峰值释放快 |
| Cycles `CUDA` | `0.421 s` | 79,146 B | 124 MiB | 124 MiB | 预编译 `sm_120` 内核直接启动 |
| Cycles `CPU`（i9-14900HX） | `0.137 s` | 79,110 B | 124 MiB | 124 MiB | 极小负载下无 GPU 派发开销 |
| `BLENDER_EEVEE`（8 TAA） | `1.366 s` | 77,555 B | 124 MiB | **`1,308 MiB`** | **关键发现**：EEVEE 渲染上下文常驻增加约 `1,184 MiB` 显存 |

#### 基准 B：`frontend/models/gate_v37.glb`（源资产：7 唯一 Mesh / 64 primitives / 161,070 顶点 / 84,960 三角面；双门实例化场景：26 Mesh 对象 / 369,832 渲染三角面，15 材质，3×1K 贴图，`--debug-cycles` 精测）

| 渲染后端 | 总 Wall 耗时 | Cycles 总耗时 | 纯追踪+降噪耗时 | Cycles 峰值同步内存 | OptiX 本地预留显存 | 备注 |
|---|---:|---:|---:|---:|---:|---|
| Cycles `OPTIX`（无降噪） | `0.554 s` | — | — | — | — | 验证星门完整双门实例化场景（8.5 万面源资产，双门实例化后约 37 万渲染三角面）稳定渲染 |
| Cycles `OPTIX` + **OptiX Denoiser** | `0.663 s`（温态 `0.409 s`） | `0.534 s` | **`0.0448 s`**（含降噪 `0.0275 s`） | `61.05 MiB` | `244.00 MiB` | `Path tracing on: RTX 5060 (OptiX)`；`Denoising on: RTX 5060 (OptiX)`；`Mapped host memory limit: 11.71 GiB` |
| Cycles `CUDA`（无降噪） | `0.298 s`（温态 `0.274 s`） | `0.273 s` | **`0.0242 s`** | `61.05 MiB` | `0 B` | `Path tracing on: RTX 5060 (CUDA)` |
| Cycles `CPU`（无降噪） | `0.090 s` | — | — | — | — | 仅在 `256×256×8`（6.5 万像素）极小规模下快于 GPU 启动开销 |

**性能外推说明（已标记为工程假设，需 Phase 2 实测校准）**：
- 在 `256×256×8 spp` 下，GPU 耗时主要来自固定同步与内核派发（~0.25–0.5s），纯光追仅 `24–45 ms`。
- 放大至正式 `1920×1080`（像素数 `31.6×`）× `64–128 spp`（采样 `8–16×`）并加入体积雾/多光源时，RT 核心与 OptiX 降噪的优势将全面释放，预计单帧英雄镜头在 **2–8 秒/帧** 区间（4 秒 120 帧英雄镜头约需 **4–16 分钟**），完全处于 RTX 5060 本地可承受范围。

---

## 3. 8 GB VRAM 与 16 GB 内存硬约束及防护策略

本机最大的资源红线不是算力不足，而是 **「8 GB VRAM（`8151 MiB`）+ 16 GB 系统 RAM（当前空闲仅 `2.14 GB`）」的组合溢出风险**：

1. **严禁触发主机内存换页溢出**：`--debug-cycles` 显示 Cycles 默认 `Mapped host memory limit` 高达 `11.71 GiB`。一旦场景显存超过 8 GB 溢出到主机共享内存，结合当前仅 2.14 GB 的空闲 RAM，将立即触发严重磁盘换页甚至驱动超时崩溃（TDR）。
2. **8 GB VRAM 场景硬预算**：
   - **常驻安全水位**：目标峰值显存控制在 **≤ 6.0 GiB**（为 WDDM 系统与驱动保留 ≥ 2 GiB 缓冲）。
   - **贴图上限**：启用 `scene.render.use_simplify = True` 与 `scene.render.simplify_texture_limit = '2048'`（当前主力舰船贴图均为 2K，星门为 1K，严禁随意引入大量未压缩 8K HDRI/贴图）。
   - **分辨率与分块**：1080p 渲染可直接单块渲染；若 Astra 要求 4K 静帧/关键帧，强制启用 `scene.cycles.use_auto_tile = True`、`tile_size = 1024`。
   - **降噪与采样**：默认开启 `OPTIX` 降噪 + 自适应采样（`use_adaptive_sampling = True`, `adaptive_threshold = 0.02`, 预览 `16–32 spp`、英雄终版 `64–128 spp`），严禁盲目拉高至 512+ spp。
   - **禁止多引擎并行**：同一时间只允许运行 **一个** 图形重任务（Blender Cycles / EEVEE、无头浏览器 WebGL 录制、Remotion 导出三者严格串行），尤其是 `BLENDER_EEVEE` 单进程就会吃掉 ~1.2 GB 常驻 VRAM。
   - **95W 笔记本热节流控制**：连续批渲染超过 15 分钟时，建议按分镜（每段 60–150 帧）分段输出 PNG 序列并支持断点续渲，同时确保电源接通与散热模式正常。

---

## 4. 本地 GPU vs 云端算力核查（严格基于可验证事实）

> 遵循审计红线：以下仅记录本机可验证配置状态；**未登录外部网页、未激活试用、未调用计费 API、未输出任何账号/令牌信息**。

| 算力方案 | 本机可验证配置现状 | 可行性与适用场景 | 仍需用户明确审批的事项 |
|---|---|---|---|
| **本地 RTX 5060 Laptop GPU（首选）** | **已完全验证可用**：Blender 5.3.1 Cycles OptiX/CUDA + NVENC 实测通过；零边际费用 | **覆盖 Phase 2/3 全部推荐工作流**（样片预览、2–4 个 1080p 英雄镜头、全部 WebGL 抓取与 Remotion/FFmpeg 合成） | 仅需确认：1) 批渲染期间释放后台内存；2) 如需实时独显录屏，在 Windows 图形设置绑定浏览器至 RTX 5060 |
| **Google Cloud（含赠金/Credit）** | 本机已装 **Google Cloud SDK `595.0.0`**（`gcloud.ps1`）；脱敏检查本地配置确认：**存在 2 个已认证凭据项（1 个 ACTIVE）**，但 **`core.project` 未配置（`False`）**，**`compute.region` / `compute.zone` 未配置（`None`）**；计费账号、赠金余额与 GPU 配额均未查询（避免触发远端/计费行为） | 仅在后续明确扩增为全片 4K / 高采样 Cycles 批量重渲染（单机预计 > 4 小时）时作为溢出备选（如 L4 / T4 抢占式实例） | 必须先获用户书面批准：1) 指定目标 Project ID 与结算/赠金账号核验；2) 设定硬性预算上限（如 ≤ $10–$20）；3) 审批区域与 GPU 配额及开机/自动关机策略 |
| **Google Colab** | 本机**无** `colab` / `jupyter` 本地 CLI 或隧道配置，无法从本地 CLI 自动化核验账号/额度 | 不推荐作为主自动化管线：免费版存在随时断连与 GPU 不可控问题；Pro/Pay-as-you-go 需付费且仍不如本地 RTX 5060 + CLI 批处理稳定 | 若启用需用户手动在浏览器登录确认账号等级、计费授权及数据上传范围 |
| **AMD Radeon Cloud** | 本机**无**任何 AMD Cloud / ROCm / HIP CLI 或配置文件；且本机无 AMD GPU（Blender `HIPEW` 不可用） | **不推荐**：缺少现成配置、需额外开通账号与付费，且云端 HIP 渲染结果与本地 OptiX 在降噪器/采样细节上存在潜在一致性风险 | 如确有明确商务/免费额度来源，需用户提供平台凭证规范、预算审批并安排单帧一致性校验 |

**算力结论**：在当前 Phase 1–3（1080p 混合管线宣传片）规模下，**100% 使用本地 RTX 5060 Laptop GPU 即可满足需求，零云端花费且可控性最高**；云端 GPU 仅保留为 Gate 2 之后的按需扩容预案。

---

## 5. 统一渲染任务接口提案（Local / Cloud 无缝切换）

为确保所有离线渲染任务（无论本地 RTX 5060 还是未来经审批的云端节点）具备一致的输入、输出、日志、防爆费与自动关机机制，建议在 Phase 2 落地统一的 `render_job.py` 调度协议：

### 5.1 任务描述符（`job.json` Schema 提案）

```json
{
  "job_id": "20261215_S01_GATE_HERO_v01",
  "target": "local_rtx5060",
  "engine": "blender_cycles_optix",
  "inputs": {
    "blend_or_script": "production/pipeline/blender/render_shot.py",
    "shot_manifest": "production/astra/shot_manifest.json",
    "shot_id": "S01_GATE_REVEAL",
    "assets_readonly": ["frontend/models/gate_v37.glb"]
  },
  "render": {
    "resolution": [1920, 1080],
    "frame_start": 1,
    "frame_end": 120,
    "samples": 64,
    "denoiser": "OPTIX",
    "adaptive_threshold": 0.02,
    "simplify_texture_limit": 2048,
    "resume_skip_existing": true
  },
  "outputs": {
    "frame_dir": "production/renders/S01_GATE_REVEAL/frames/",
    "pattern": "frame_####.png",
    "preview_mp4": "production/renders/S01_GATE_REVEAL/preview.mp4"
  },
  "logs": {
    "stdout_log": "production/logs/20261215_S01_GATE_HERO_v01.log",
    "metrics_json": "production/logs/20261215_S01_GATE_HERO_v01.metrics.json"
  },
  "guards": {
    "dry_run": false,
    "max_wall_minutes": 30,
    "max_vram_mib": 6800,
    "min_free_ram_mib": 1024,
    "max_cost_usd": 0.0,
    "require_explicit_approval_if_paid": true,
    "cloud_auto_shutdown_idle_minutes": 10,
    "cloud_hard_ttl_minutes": 45
  }
}
```

### 5.2 核心治理与安全机制

1. **前置健康检查（Preflight）**：启动渲染前自动执行 `nvidia-smi` 与系统内存检查；若空闲 RAM < `min_free_ram_mib`（1024 MiB）或 VRAM 已被其他进程占用 > 2500 MiB，立即以非零退出码拒绝执行，防止 OOM 拖死主机。
2. **断点续渲（Idempotent Resume）**：开启 `resume_skip_existing: true`，按单帧落盘 PNG 后跳过已完成帧，天然容忍中断与热管理暂停。
3. **硬成本守卫（Cost Guard）**：`target != "local_rtx5060"` 或 `max_cost_usd > 0` 时，调度器默认阻断，必须携带显式审批标记（如人工签发的 `--approved-budget-token`）并在云端实例 metadata 中写入硬超时自毁/关机脚本（`cloud_hard_ttl_minutes` + 空闲 `10 min` 自动 `shutdown -h now` / 实例停机），彻底杜绝忘记关机导致的费用泄漏。
4. **统一指标回传（`metrics.json`）**：每次任务结束后记录每帧均值/峰值耗时、峰值 VRAM、退出码与输出帧校验数，直接供独立 QA（Agent C）做 L1/L2 质量与完整性核验。

---

## 6. L1 更正记录（2026-12-15）

依据独立 QA 交叉审阅报告 [`production/qa/PHASE1_L1_CROSS_REVIEW.md`](../qa/PHASE1_L1_CROSS_REVIEW.md)，对本报告中以下事实口径完成更正（原有 Cycles / OptiX / CUDA / CPU 耗时与显存实测数据保持不变，未重跑基准）：

1. **`gate_v37.glb` 源资产与实例化渲染负载拆分（回应 L1 C1）**：
   - 更正第 2.2 节基准 B 标题与 OPTIX 备注：原先仅写作「369,832 三角面，26 Mesh」及「37 万面实机星门」，现明确区分为**存储源资产（7 唯一 Mesh / 64 primitives / 161,070 顶点 / 84,960 三角面）**与**双门镜像实例化渲染场景（26 Mesh 对象 / 369,832 渲染三角面）**，与资产清单、QA 基线及 `3D_PIPELINE_REPORT.md` 保持一致。
