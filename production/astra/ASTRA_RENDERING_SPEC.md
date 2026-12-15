# S15-v01｜渲染与验收规格

**仅为 Gate 1 后的样片设计**。本机串行，零付费，1920×1080 全幅方像素，逐行 CFR 30/1，15.000 s，450 帧，从 0000 开始。素材、帧、缓存、报告分别存入下一阶段新分配的隔离目录，下面的相对路径均指该目录。当前没有制作任务在运行。

## 1　分镜生产路径

| 镜头 | 主路径 | 失败时怎么做 |
|---|---|---|
| T01 · 60 帧 | Blender 5.3.1 后台 Cycles / RTX 5060 Laptop OptiX。只导入 `gate_v37.glb`，保留层级和实例。线性 half EXR、ZIP，保留 Combined，试灯另留 Albedo / Normal / Z。单次 AgX 视图变换到不透明 16-bit sRGB PNG。 | OptiX 出错后先记日志，CUDA + OIDN 重测同三帧，统一整镜后端。仍超限则用相同门体的 Three.js 独立近景重新评审。禁用低模替身。 |
| T02 · 150 帧 | 原生 Three.js 连续穿门。隔离回放页引用同版本只读资源，热身结束再从起飞姿态取帧。片外回放层去掉待机按钮，保留实际接管。 | 若权限或复现条件不满足，改整页原速采集，保留原始时间戳，掉帧则重录。 |
| T03 · 150 帧 | 标准 DLL 独立内存状态，按[输入表](ASTRA_SHOT_DESIGN.md)输出第 27 课快照，经同版本客户端重放。整页无损 PNG，必须含 WebGL、战术画布和训练 DOM。 | 实时训练录制需明示演习并以实际解盟重新对齐声音及帧表。无连续来源就停在此镜，禁止后期合成假事件。 |
| T04 · 90 帧 | 独立本地排版页加载原 WOFF2 及核准中文字体，按帧指定分笔位置，整页 PNG。线性合成后统一转入 sRGB 帧序列。 | 缺字先锁字体再导。不能使用带 CTA 的旧截图。 |

**实机时钟**　浏览器视口 1920×1080、DPR=1，实查画布背板 2,073,600 像素，低于 2,560,000 上限。先记实际 GPU、WebGL2 与浮点缓冲能力。Phase 1 的无头环境默认 Intel UHD，不能假定跑在独显。浏览器缓存不等同于安装了驱动库。先用系统已有浏览器与可用的本地捕获接口，不依赖 Remotion、npm 安装或系统图形设置更改。

- 原 server 用墙钟与 60 Hz 目标步长。只暂停浏览器或定时截屏不能获得确定性。首选隔离回放驱动，标准 DLL `empire_is_demo_mode()==0`，`empire_export_json(viewer=0,godView=0)`。独立对齐模拟 tick、performance.now、rAF、定时器和 CSS 动画。每输出一帧推进两个 1/60 秒子步，保持输入和事件顺序，首帧例外。两次快照应顺序交给回放客户端，再在目标时间完成绘制。记录 tick、phase、actor、输入和 PTS。检查游戏已有的两步位置缓冲，关系事件不额外延迟。
- T02 记录实际初始种子、出生点和标题待机相位。起飞前预编译，控制 flightTime 的首步相位，接管前不提前推进战斗。T03 在训练状态 k=0 预热，稳定缩放和字体后重新归零采集钟，空转不能消费模拟步。鼠标屏幕位置按相机反投影核实。固定粒子随机源或登记其不可复现项。浏览器生成与艺术检查分段，控制台无加载或着色错误。
- 正常启动核对 `run_v37.bat → build.bat → server/game_server.py → frontend/index.html`，19765/19766。启动器会重新编译，保护源目录时用已核实的 DLL 与隔离回放入口。无需启动原服务即可做内存验证。真实联调只开一个客户端，完成后仅释放本任务占用的进程和端口。

## 2　离线采样与预算

| 环节 | 执行值 |
|---|---|
| 路径 | `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe`，后台、factory startup、禁自动执行。仅启用目标 GPU。 |
| 预览 / 样片 | 960×540、16 spp 判构图。1080p 先 64 spp、自适应阈值 .02、最少 16 spp、OPTIX 降噪与 RGB_ALBEDO_NORMAL。相邻高光爬动先查法线，再试 96 spp / .015、上限 128 / .01。 |
| 光路 | 总 5，漫反射 2，光泽 3，透射 2，体积 0 起。禁用反射与折射焦散。135° 快门只给 T01。锁定采样种子，比较连续 12 帧，降噪吞灯隙须返工。 |
| 显存 | 实测总 8151 MiB。目标整机已用 ≤6,000 MiB，超过 6,144 MiB 暂停下一批，≥6,800 MiB 停本作业。优先关持久缓存、去非必要 passes、限纹理、分层。不得依赖共享内存溢出。 |
| 资源 | 门 1K、船 2K。`scene.render.use_simplify=True` 配 `scene.cycles.texture_limit_render='2048'`。实例共享。1080p 单块起，受限试 1024 块。禁 4K 超采与 8K 环境贴图。 |
| 启动门槛 | 新批次前可用 RAM ≥2,048 MiB，基线已用显存 ≤2,500 MiB，工作盘剩余 ≥20 GiB。目标可用 RAM ≥4 GiB。运行中可用 RAM <1,024 MiB、磁盘余量 <10 GiB、设备丢失或开始持续换页就停。先缩小作业，不关用户程序。 |
| 成本与时间 | 本机边际服务预算 ¥0，无云实例、外部计费、资源购买或大软件安装。首轮 GPU 批次上限 15 分钟，样片离线总额先限 45 分钟。触限先停并报瓶颈，不自行转云。变更成本须另行明确批准。 |

每 0.5 秒记录一次 GPU 已用、温度、时间和系统可用内存，另记渲染器峰值。短峰可能漏采。Blender、WebGL、编码三个重作业严格串行。前阶段 256² / 8 spp 测试不能承诺 1080p 帧时。按温机 P95 秒/帧 × 剩余帧数 × 1.25 加启动开销估算。以 60 帧、8 s/帧为例，余量后约 10 分钟，**只是算例**。

## 3　检查点与恢复

1. **静帧**　F006、045、059 看黑位、门边与反射。F060、115、197、210、272、273、345、378 查比例、关系、字形。相机和着色确认前不铺全序列。
2. **动态小段**　先出 F036–047、105–124、190–202、268–290、336–365。验收接管、亮缝稳定、换模同位、松火和切字。实测内存、热态帧时、可见触点及连续性，按上述预算复算。
3. **批次**　T01 每 30 帧存一次检查点，WebGL 每 50 帧。文件先写临时名，解码核对尺寸与编号后改正式名。清单记录源哈希、镜头版本、参数、帧号、输入步、耗时、峰值及输出哈希。恢复时只跳过哈希与参数都一致的帧。状态镜头从镜头起点重放到缺帧，不以任意中间快照重建历史粒子。
4. **装配**　`frames/f_%04d.png` 为统一 sRGB full RGB 帧，0000–0449 无缺号。`mix.wav` 为 48 kHz、立体声、24-bit、每声道 720,000 样点。不得用补帧、末帧拉长或 `-shortest` 隐藏不同步。

## 4　色彩与交付

旧片 `bt470bg / pc / yuvj420p` 仅作参考，无需剪入。统一帧进入编码器之前做完视图变换，随后显式从 sRGB full 转到 709 limited。先验证灰阶 0/1/2/4/8/16/32 和光轨渐变，压片回读时做逆变换再比 RGB。不能只改标签。下面是样片阶段在新版本目录使用的 PowerShell 模板。当前仅用 128×72、0.1 秒黑场和静音测试编码参数到 null，未输出样片。

```powershell
$masterFilter = 'format=gbrp16le,zscale=matrixin=gbr:transferin=iec61966-2-1:primariesin=709:rangein=full:matrix=709:transfer=709:primaries=709:range=limited:dither=error_diffusion,format=yuv422p10le'
$reviewFilter = 'zscale=matrixin=709:transferin=709:primariesin=709:rangein=limited:matrix=709:transfer=709:primaries=709:range=limited:dither=error_diffusion,format=yuv420p'
ffmpeg -n -framerate 30 -start_number 0 -i frames/f_%04d.png -i mix.wav -map 0:v:0 -map 1:a:0 -vf $masterFilter -r 30 -fps_mode cfr -c:v prores_ks -profile:v 3 -color_range tv -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a pcm_s24le -ar 48000 -ac 2 S15_v01_master.mov
if ($LASTEXITCODE -ne 0) { throw '母版编码失败' }
ffmpeg -n -i S15_v01_master.mov -map 0:v:0 -map 1:a:0 -vf $reviewFilter -r 30 -fps_mode cfr -c:v libx264 -profile:v high -crf 16 -preset slow -color_range tv -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 320k -ar 48000 -ac 2 -movflags +faststart S15_v01_review.mp4
if ($LASTEXITCODE -ne 0) { throw '审片编码失败' }
ffprobe -v error -count_frames -show_streams -show_format -of json S15_v01_review.mp4
ffprobe -v error -select_streams v:0 -show_entries frame=best_effort_timestamp_time,duration_time -of csv=p=0 S15_v01_review.mp4
ffmpeg -v error -xerror -i S15_v01_review.mp4 -map 0:v:0 -map 0:a:0 -f null -
ffmpeg -hide_banner -i S15_v01_review.mp4 -vn -af ebur128=peak=true -f null -
```

## 5　独立 QA 放行条件

按 [QA_CHECKLIST](../qa/QA_CHECKLIST.md) 逐项记录 pass / warn / fail / skipped，包括工具版本和命令。L0 改基线才重跑。L1 对母版、审片版都做全解码，单视频单音频，450 个显示帧，PTS 单调、步长 1/30 秒，15 s，709 三标签、TV 范围。核对解码音轨首末对齐、无削波、−16±1 LUFS-I、≤−1 dBTP。逐帧哈希或 mpdecimate 只提示疑似重复，T04 有意静止不作丢帧。

对照[验光尺](ASTRA_LIGHTING_AND_MATERIAL_GUIDE.md)、[声音协议](ASTRA_MUSIC_DIRECTION.md)及分镜复查。切点 ±2 帧、五肋、舰模层级、中文缺字、屏幕缩小和静音首看均需人审。缺失真实动作、原生标识、音乐、完整解码、音画同步或独立审查时退回对应工序。通过 QA 只能送用户审样，绝不自动通过 Gate 2。
