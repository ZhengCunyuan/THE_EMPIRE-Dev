# 《帝国余烬：暗林法则》技术环境审计报告（Phase 1）

- **审计角色**：Agent B / Technical Production Engineer（Antigravity）
- **审计工作区**：`C:\Users\35596\Desktop\THE_EMPIRE_Main`
- **审计时间**：2026-12-15（本地时间）
- **仓库状态**：当前分支 `feat/v40-training`（HEAD `2a43d80`）；工作区仅含既有变更 `M AGENTS.md` 与 `?? production/`；本次审计未修改任何游戏源码、模型、清单或 Git 配置。

---

## 1. 摘要结论

1. **本地制作能力基本完备，无需安装重型新引擎**：本机配备 **Intel Core i9-14900HX（24C/32T）+ NVIDIA GeForce RTX 5060 Laptop GPU（8151 MiB VRAM，Blackwell `sm_120`）**，并已就绪 **Blender 5.3.1**、**FFmpeg 9.1（含 NVENC 硬件编码）**、**Node.js 24.22.3 / npm / pnpm**、**Python 3.15.2（含 OpenCV 5.1.0 / Pillow 13.0.0 / NumPy 2.5.4）**、**GCC 16.2.0** 以及 **Playwright Chromium 156 / Microsoft Edge 159（均支持 WebGL 2.0）**。
2. **明确不存在/未安装的组件**：**Unreal Engine 未安装**（仅残留 25 字节配置文件）、**ComfyUI 本地服务未安装/未运行**、**HyperFrames 未安装**、系统级独立 Google Chrome 可执行文件未安装、**`nvcc`（CUDA Toolkit）未安装**、**WSL 未安装 Linux 发行版**。
3. **四项需在 Phase 2 前关注的环境缺口与约束**：
   - **系统物理内存紧张**：总内存仅 `15.71 GB`，审计期间空闲内存仅 `2.14 GB`，严禁在未清理桌面后台进程的情况下同时并行运行 Blender 渲染 + 无头浏览器录制 + Remotion 打包。
   - **无头浏览器默认落在核显**：Playwright Chromium 与 Edge 在无头模式下均默认使用 `Intel(R) UHD Graphics` 而非 RTX 5060 独显，WebGL 高帧率录制前需在 Windows 图形设置中将目标浏览器指定为「高性能（RTX 5060）」。
   - **Remotion 脚手架依赖尚未安装**：`trailer/` 仅有 `package.json`（Remotion `4.0.549`）与 `package-lock.json`，`trailer/node_modules/` 不存在，且 `src/Composition.tsx` 为空白占位组件。
   - **Blender 未加入系统 `PATH`**：须通过绝对路径 `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` 调用（脚本 `scripts/gen_3d_ship.py` 已内置该默认候选路径）。

---

## 2. 硬件、操作系统与 Shell 环境

### 2.1 实测命令

```powershell
$os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor
$cs = Get-CimInstance Win32_ComputerSystem
$gpu = Get-CimInstance Win32_VideoController
$disks = Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3"
$os | Select-Object Caption, Version, BuildNumber, OSArchitecture | Format-List
$cpu | Select-Object Name, NumberOfCores, NumberOfLogicalProcessors, MaxClockSpeed | Format-List
"TotalPhysicalMemory_GB: {0:N2}" -f ($cs.TotalPhysicalMemory / 1GB)
"FreePhysicalMemory_GB: {0:N2}" -f ($os.FreePhysicalMemory / 1MB)
$disks | Select-Object DeviceID, @{n='SizeGB';e={[math]::Round($_.Size/1GB,2)}}, @{n='FreeGB';e={[math]::Round($_.FreeSpace/1GB,2)}} | Format-Table -AutoSize
$gpu | Select-Object Name, DriverVersion, AdapterRAM, CurrentHorizontalResolution, CurrentVerticalResolution, CurrentRefreshRate, Status | Format-List
$PSVersionTable | Format-Table -AutoSize
```

### 2.2 观察结果汇总

| 维度 | 实测结果 | 工程影响与备注 |
|---|---|---|
| 操作系统 | Microsoft Windows 11 家庭版 中文版，Version `10.0.26300`（Build 26300，64 位） | 原生 Windows 环境 |
| CPU | Intel(R) Core(TM) i9-14900HX（24 核 / 32 逻辑处理器，标称基准 2200 MHz） | CPU 编解码与短时几何/脚本处理充裕 |
| 物理内存（RAM） | 总计 `15.71 GB`，审计采样时空闲 `2.14 GB` | **高风险瓶颈**：批量渲染或录制前需关闭非必要常驻应用，避免换页抖动或 OOM |
| 磁盘空间 | `C:` 总计 `400 GB` / 可用 **`82.65 GB`**；`D:` 总计 `551.46 GB` / 可用 **`37.25 GB`** | 足以存放 PNG 序列帧与中转视频，但**不足以安全安装 Unreal Engine（40–80 GB）** |
| 显示器与图形适配器 | `Intel(R) UHD Graphics`（驱动 `32.0.101.7088`，当前输出 `2560×1600 @ 240Hz`）<br>`NVIDIA GeForce RTX 5060 Laptop GPU`（WMI 驱动 `32.0.16.1656`，`nvidia-smi` `616.56`，`8151 MiB` VRAM）<br>`GameViewer Virtual Display Adapter`（驱动 `15.6.5.199`） | Optimus 双显卡架构，主显示挂在核显；WMI `AdapterRAM` 因 32 位上限截断显示为 4 GB，以 `nvidia-smi` 的 `8151 MiB` 为准 |
| 默认 Shell | Windows PowerShell `5.1.26100.10248`（Desktop Edition） | `pwsh`（PS 7+）与 `bash` 均不在 `PATH` 中；自动化脚本需兼容 PowerShell 5.1 或采用 Python 跨平台封装 |
| WSL | `C:\Windows\system32\wsl.exe` 存在，但 `wsl --list --verbose` 报错提示「适用于 Linux 的 Windows 子系统没有已安装的分发」（退出码 1） | 不可假设存在 WSL Linux 环境 |

---

## 3. 核心开发工具与运行时清单（已核验版本与路径）

### 3.1 核验命令

```powershell
# PATH 检索
@('python','python3','py','node','npm','pnpm','npx','ffmpeg','ffprobe','git','gcc','pwsh','bash','wsl','blender','codex','gemini','agy','antigravity','gcloud','colab','aws','az','hyperframes','remotion','chrome','msedge','nvidia-smi','nvcc','orca') |
  ForEach-Object { $c = Get-Command $_ -ErrorAction SilentlyContinue; "$_ => $(if($c){$c.Source}else{'NOT_FOUND_IN_PATH'})" }

# 版本核验
python --version; py -0p; node -v; npm -v; pnpm -v
ffmpeg -version | Select-Object -First 3
ffprobe -version | Select-Object -First 2
git --version; gcc --version | Select-Object -First 1
codex --version; gemini --version; agy --version; orca --version; gcloud --version
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --version
```

### 3.2 工具状态总表

| 工具/组件 | 状态 | 实测版本 | 确切可执行文件路径 | 备注 |
|---|---|---|---|---|
| **Python（默认）** | 已就绪 | `Python 3.15.2` | `C:\Python315\python.exe` | 另通过 `py -0p` 检测到 3.13（第三方项目内嵌）与 Astral CPython 3.12.16；`python3.exe` 为 Microsoft Store 别名 |
| **Python（Blender 内置）** | 已就绪 | `Python 3.13.13` | `C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe` | 供 `bpy` 脚本使用，与系统 Python 3.15 隔离 |
| **Node.js** | 已就绪 | `v24.22.3` | `C:\Users\35596\AppData\Roaming\npm\node.exe` | 满足 `trailer/package.json` 的 `>=24` 引擎约束 |
| **npm / pnpm** | 已就绪 | `npm 11.19.1` / `pnpm 12.15.0` | `C:\Users\35596\AppData\Roaming\npm\npm.cmd`<br>`C:\Users\35596\AppData\Roaming\npm\pnpm.ps1` | 全局已装 `@openai/codex`、`@google/gemini-cli`、`invideo@0.1.3` 等 |
| **FFmpeg / ffprobe** | 已就绪 | `9.1-full_build-www.gyan.dev` | `C:\Users\35596\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\ffmpeg.exe`（同目录 `ffprobe.exe`） | 实测支持 `h264_nvenc`、`hevc_nvenc`、`av1_nvenc`、`libx264`、`libx265`、`prores_ks`、`libopencolorio`、`libvmaf` |
| **Git** | 已就绪 | `2.55.0.windows.5` | `C:\Program Files\Git\cmd\git.exe` | 仓库历史与标签完整 |
| **GCC（游戏内核编译）** | 已就绪 | `gcc.exe (Rev4, Built by MSYS2 project) 16.2.0` | `C:\msys64\ucrt64\bin\gcc.exe` | 仓库内 `build\empire_core.dll`（92,195 B）与 `build\empire_cli.exe`（113,055 B）均已于当日编译存在 |
| **Blender** | 已就绪（不在 PATH） | `5.3.1`（hash `6dba84d904e6`，2026-12-08） | `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` | 命令行 `--background --factory-startup --python` 实测可用；另有 `blender-mcp` 插件位于 `~/.gemini/config/plugins/blender-mcp` |
| **Unreal Engine** | **未安装** | N/A | 无 `UnrealEditor.exe` | 仅 `%LOCALAPPDATA%\UnrealEngine\5.8\Saved\Config\Windows\Manifest.ini`（25 字节：`[Manifest] Version=2`），C:/D: 搜索均无编辑器安装 |
| **ComfyUI** | **未安装（仅插件）** | N/A | 无本地安装目录；`127.0.0.1:8188` 返回 `False` | 仅 `~/.gemini/config/plugins/comfyui-mcp` MCP 技能插件存在，无本地 ComfyUI 服务 |
| **HyperFrames** | **未安装** | N/A | 未在 PATH / 全局 npm / 用户目录检出 | 不可作为本机现成管线依赖 |
| **Remotion** | **仅脚手架（未装依赖）** | 声明 `4.0.549`（`@remotion/cli` & `remotion`） | `trailer\node_modules\.bin\remotion.cmd` 不存在（`False`） | `trailer/package.json` + `package-lock.json`（187,360 B）已存在，配置启用 Rspack；需运行 `npm ci` 后方可执行渲染 |
| **Microsoft Edge** | 已就绪（不在 PATH） | `159.0.4402.55` | `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` | 实测 `--headless=new` 支持 WebGL 2.0 |
| **Playwright Chromium** | 已就绪（缓存） | `156.0.8078.4`（Google Chrome for Testing） | `C:\Users\35596\AppData\Local\ms-playwright\chromium-1248\chrome-win64\chrome.exe`（另有 `chromium-1243` 及 `chromium_headless_shell-1248/1243`） | 实测 `--headless=new` 支持 WebGL 2.0；系统常规版 `chrome.exe` 未安装 |
| **Mozilla Firefox** | 已就绪（不在 PATH） | `162.0` | `C:\Program Files\Mozilla Firefox\firefox.exe` | 备用浏览器 |
| **Codex CLI / App** | 已就绪 | `codex-cli 0.177.4` | `C:\Users\35596\AppData\Roaming\npm\codex.ps1`；目录 `C:\Users\35596\AppData\Local\Programs\Codex++` 存在 | 供 Astra 等工作流调用 |
| **Gemini CLI / App** | **已安装（ORCA Worker 不可用）** | CLI `0.73.0`；App `app-1.27.4` | `C:\Users\35596\AppData\Roaming\npm\gemini.ps1`<br>`C:\Users\35596\AppData\Local\Google\Gemini\Gemini.exe` | CLI 已安装但**不能用于运行 ORCA Worker**：首次 ORCA worker 启动失败，返回 `notSignedIn` 及 `Gemini Code Assist for individuals is no longer supported; migrate to Antigravity`；Gemini 模型需通过 **Antigravity（`gemini-4-neon`）** 调用（Phase 1 调研与技术 worker 实际运行通道） |
| **Antigravity CLI / App** | 已就绪 | CLI `agy 1.5.30`；App `2.40.0.0` | `C:\Users\35596\AppData\Local\agy\bin\agy.exe`<br>`C:\Users\35596\AppData\Local\Programs\antigravity\Antigravity.exe` | 正常可用（命令名为 `agy`，无 `antigravity` PATH 别名）；为本机运行 Gemini 模型（`gemini-4-neon`）的实测可用 ORCA Worker 通道 |
| **Orca CLI** | 已就绪 | `1.4.307` | `C:\Users\35596\AppData\Local\Programs\orca\resources\bin\orca.exe` | 多代理编排运行时 |
| **Google Cloud SDK** | 已安装（未设项目） | `595.0.0`（`gsutil 5.38`, `bq 2.1.42`） | `C:\Users\35596\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.ps1` | 详见 GPU 报告第 4 节（已脱敏核验，未打印凭据） |
| **Docker / CUDA Toolkit** | **未安装** | N/A | `docker`、`nvcc`、`rocm-smi`、`jupyter`、`colab` 均 `NOT_FOUND` | 本地无法运行 Docker 容器或自行编译 CUDA 扩展，但不影响 Blender 预编译内核与 NVENC |

---

## 4. Python 图像处理与脚本依赖核验

### 4.1 实测命令与输出

```powershell
python -c "
for mod in ['cv2','PIL','numpy','torch','websockets','playwright','aiohttp','requests','trimesh','pygltflib','scipy','imageio','matplotlib']:
    try:
        m = __import__(mod)
        print(mod, '=>', getattr(m, '__version__', 'installed'), getattr(m, '__file__', ''))
    except Exception as e:
        print(mod, '=> MISSING:', type(e).__name__, e)
"
```

关键实测输出：
- `cv2 => 5.1.0`（`C:\Users\35596\AppData\Roaming\Python\Python315\site-packages\cv2\__init__.py`）
- `PIL => 13.0.0`（`C:\Users\35596\AppData\Roaming\Python\Python315\site-packages\PIL\__init__.py`）
- `numpy => 2.5.4`（`C:\Users\35596\AppData\Roaming\Python\Python315\site-packages\numpy\__init__.py`）
- **缺失**：`torch`、`websockets`、`playwright`、`aiohttp`、`requests`、`trimesh`、`pygltflib`、`scipy`、`imageio`、`matplotlib` 均 `ModuleNotFoundError`。

### 4.2 对既有游戏与脚本的影响

- **游戏本地桥接服务（`server/game_server.py`）**：已源码核查，采用 **100% Python 标准库**（`ctypes` + `http.server` + 自实现 RFC6455 WebSocket），**不依赖** `websockets` 包，Python 3.15 可直接运行。
- **AI 图生 3D 脚本（`scripts/gen_3d_ship.py`）**：同样仅用标准库（`urllib.request` 等），但根目录 `.env` / `.env.local` 当前均为 `False`（不存在），未配置外部图生 3D API Key。
- **自动化录制依赖**：虽然 Playwright 的 Chromium 二进制（`chromium-1248`）已缓存在本地，但 Python 端 `playwright` 包未安装；如 Phase 2 需要通过 Playwright 驱动确定性录屏，可优先使用 Node.js 侧轻量脚本（或在审批后于独立虚拟环境/子目录安装 `playwright-core` 指向已缓存的 `chrome.exe`，无需重复下载浏览器）。

---

## 5. 浏览器与 WebGL 2.0 可行性实测

游戏前端（Three.js `r170`，`frontend/orbital_bodies.js` 使用 `THREE.Data3DTexture` 与 GLSL `sampler3D`，`frontend/renderer.js` 使用 HDR `EffectComposer` + `UnrealBloomPass` + `ACESFilmicToneMapping`）**强依赖 WebGL 2.0 与浮点渲染缓冲**。

### 5.1 实测方法与结果

通过本地临时 HTTP 服务加载最小 WebGL 2 探针页面，分别在 Playwright Chromium 156 与 Microsoft Edge 159 的 `--headless=new` 默认模式及 `--use-gl=angle --use-angle=d3d11 --ignore-gpu-blocklist` 模式下执行 `--dump-dom`，两款浏览器在两种模式下均返回一致结果（退出码 `0`）：

```json
{
  "webgl2": true,
  "vendor": "WebKit",
  "renderer": "WebKit WebGL",
  "version": "WebGL 2.0 (OpenGL ES 3.0 Chromium)",
  "shadingLanguageVersion": "WebGL GLSL ES 3.00 (OpenGL ES GLSL ES 3.0 Chromium)",
  "unmaskedVendor": "Google Inc. (Intel)",
  "unmaskedRenderer": "ANGLE (Intel, Intel(R) UHD Graphics (0x0000A788) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "maxTextureSize": 16384,
  "max3DTextureSize": 2048,
  "maxRenderbufferSize": 16384,
  "extColorBufferFloat": true
}
```

### 5.2 关键发现与风险提示

1. **功能完全可行**：WebGL 2.0、`sampler3D`（`max3DTextureSize=2048` 远超游戏 `64³` 噪声纹理需求）与 `EXT_color_buffer_float` 均确认可用，可直接渲染本仓库 V40 实机画面。
2. **硬件调度缺口（重要）**：即使传入 `powerPreference: 'high-performance'` 与 `--use-angle=d3d11`，在 Windows Optimus 双显卡默认策略下，Chromium/Edge 进程仍被路由至 **Intel UHD Graphics 核显**。若以 1080p/60fps 实时录屏，核显可能出现掉帧；但若采用**固定步长逐帧截图（deterministic frame-step capture）**，画质不受实时帧率限制，且在 Windows 图形设置中将目标 `chrome.exe` 绑定至 RTX 5060 后可显著加速。

---

## 6. 仓库既有视频与参考资产核查

通过 `ffprobe` 检查根目录已有演示视频 `the_empire_title_intro_10s.mp4`：

```powershell
ffprobe -v error -show_format -show_streams 'C:\Users\35596\Desktop\THE_EMPIRE_Main\the_empire_title_intro_10s.mp4'
```

- 规格：`1920×1080`（16:9），`30 fps`，`300 帧`（`10.000s`），`H.264 High`（`libx264`），`yuvj420p`（PC full range，未标记 color_primaries/transfer），码率 `2.78 Mbps`，大小 `3,480,960 B`，**无音轨**。
- 启示：最终宣传片交付时须统一色彩范围与元数据标记（强制 `bt709` + `yuv420p` limited range，避免不同播放器发灰/偏暗，详见 `3D_PIPELINE_REPORT.md`）。

---

## 7. 未解决缺口与待确认假设清单

| 编号 | 缺口 / 假设 | 当前状态 | 建议处置 |
|---|---|---|---|
| G1 | `trailer/node_modules` 未安装 | 尚未执行 `npm ci` | 进入 Phase 2/3 前需确认允许在 `trailer/` 执行 `npm ci`（或将合成工程放在 `production/` 独立目录以严格保护原有 `trailer/`） |
| G2 | 系统空闲内存偏低（2.14 / 15.71 GB） | 受常驻桌面/IDE 进程占用影响 | 批量渲染和录制阶段执行串行作业调度，禁止同时跑多引擎 |
| G3 | 无头浏览器默认路由至 Intel 核显 | 实测确认 | 如需实时录屏，需用户授权在 Windows 图形设置绑定 RTX 5060；逐帧离屏抓取则可先在现状下无阻塞运行 |
| G4 | 无本地 ComfyUI / Unreal / HyperFrames / Docker | 实测确认 | 不将其纳入主路线；不建议在本机安装 UE（磁盘风险） |
| G5 | 仓库 `.env` 不存在 | 未配置外部 AI 生成 API 密钥 | 现阶段优先复用仓库现有 `.glb` 与实机资产，零外部付费依赖 |
| G6 | Gemini CLI 无法作为 ORCA Worker 运行 | 首次 ORCA worker 启动因 `notSignedIn` 与 Gemini Code Assist 个人版停用提示失败 | 涉及 Gemini 模型的 ORCA worker 统一经 Antigravity（`gemini-4-neon`）调度，不直接派发至 `gemini` CLI |

---

## 8. L1 更正记录（2026-12-15）

依据 Phase 1 L1 复核要求，对本报告第 3.2 节与第 7 节完成如下更正（保留既有版本与路径实测证据，未修改任何系统配置）：

1. **Gemini CLI / App 运行状态更正**：
   - 将第 3.2 节 `Gemini CLI / App` 状态由原先仅凭 `--version` 探针判定的「已就绪 / 正常可用」更正为 **「已安装（ORCA Worker 不可用）」**，补充记录首次 ORCA worker 启动失败的真实报错（`notSignedIn` 与 `Gemini Code Assist for individuals is no longer supported; migrate to Antigravity`）。
   - 同步在第 3.2 节 Antigravity 行与第 7 节（新增 `G6`）中明确：本机 Gemini 模型实际通过 **Antigravity（`gemini-4-neon`）** 正常可用，Phase 1 调研与技术 worker 均经该通道执行。
