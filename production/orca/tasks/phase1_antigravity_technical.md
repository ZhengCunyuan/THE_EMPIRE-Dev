# ORCA Task — Agent B / Antigravity

Role: Technical Production Engineer
Project: 《帝国余烬：暗林法则》 / THE EMPIRE
Workspace: `C:\Users\35596\Desktop\THE_EMPIRE_Main`
Stage: Phase 1 — environment and pipeline audit
Owner of output files: `production/technical/**`

## Mission

Perform a real, reproducible technical audit of this machine and the repository, then recommend
the lowest-risk production route for a cinematic trailer. Prefer reusing the existing game
runtime, browser/WebGL assets and Remotion trailer scaffold over adding duplicate engines.

Do not install large software or change the game's source/assets. Prefer read-only inspection
and small disposable test files under `production/technical/`. Do not launch paid cloud
resources. Do not print or copy credentials.

## Required deliverables

Write these files, in Simplified Chinese with exact commands and observed outputs:

1. `production/technical/TECHNICAL_ENVIRONMENT_REPORT.md`
   - OS, CPU, RAM, free disk, display, shell, Python, Node/npm/pnpm, FFmpeg/ffprobe, Git,
     OpenCV/Pillow availability, Blender, Unreal Engine, ComfyUI, HyperFrames, Remotion,
     browser/WebGL feasibility, Codex, Gemini and Antigravity CLI/app presence.
   - Verify versions, not just presence. Note unresolved gaps. Record exact executable paths.

2. `production/technical/3D_PIPELINE_REPORT.md`
   - Compare the practical routes: existing Three.js/WebGL runtime, Blender 5.3 + Python +
     Geometry Nodes/Cycles/Eevee, Remotion composition, and Unreal Sequencer/Movie Render Queue
     only if Unreal is actually available.
   - Inspect the existing scripts and GLB pipeline. Verify what Blender can load, how the
     models are built, and whether Blender background mode and Python API work here.
   - Recommend an asset flow, camera/render boundary, version control rules and automation
     interface for Astra's later design work. Keep final aesthetic decisions for Astra.

3. `production/technical/GPU_COMPATIBILITY_REPORT.md`
   - Actual GPU model/VRAM/driver/CUDA capability, Blender Cycles device discovery, OptiX or
     CUDA availability, and a small bounded render test if feasible. Report runtime and memory.
   - Local GPU vs Google Colab / Google Cloud credit / AMD Radeon Cloud: document only what is
     configured or verifiable. Do not sign up, accept billing, or spend credits. State clearly
     what still needs approval.
   - Include a unified render-job interface proposal (inputs, outputs, logs, cost guard,
     auto-shutdown) and constraints for 8 GB VRAM.

## Constraints

- Modify only files under `production/technical/`. Never edit game source, existing models,
  trailer source, package manifests or git configuration.
- Keep test renders small (for example <= 256x256, <= 8 samples). No multi-minute or paid jobs.
- Cite exact commands and key output lines, and flag assumptions.
- Finish by reporting files written, the recommended route, verified GPU facts and blockers.

