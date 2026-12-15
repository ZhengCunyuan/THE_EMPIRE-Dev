# ORCA Task — Agent B / Antigravity (Phase 1 technical corrections)

Role: Technical Production Engineer
Workspace: `C:\Users\35596\Desktop\THE_EMPIRE_Main`
Stage: Phase 1 — apply QA L1 corrections to your own reports
Owner of output files: `production/technical/**`

## Mission

Read `production/qa/PHASE1_L1_CROSS_REVIEW.md` and apply the factual corrections that affect
the technical reports, without changing the original evidence trail or any game files.
Only edit files under `production/technical/`.

## Required corrections

1. `gate_v37.glb` — distinguish clearly between the **stored asset** and the **instanced
   scene**:
   - stored asset: 7 meshes / 64 primitives / 161,070 vertices / 84,960 triangles (QA and
     Blender unique-mesh probe agree);
   - mirrored/double-gate scene after instancing: 26 mesh objects / 369,832 rendered
     triangles (and roughly 373,376 instance-summed vertices if you can reproduce it).
   - The claim "703,796 vertices" is not reproducible; correct or remove it.
   - Replace "37 万面硬表面模型" phrasing with accurate wording, e.g. "8.5 万面源资产，
     双门实例化后约 37 万三角面". Keep both numbers visible so Astra can budget properly.
2. `stargate_wing_user.glb`: 53,367 vertices, not 53,347.
3. `TECHNICAL_ENVIRONMENT_REPORT.md` Gemini row: mark the CLI as installed but **not
   operational for ORCA workers** because the first ORCA worker start failed with
   `notSignedIn` and "Gemini Code Assist for individuals is no longer supported; migrate to
   Antigravity". Gemini models are usable through Antigravity (`gemini-4-neon`), which is
   what the research and technical workers actually used.
4. If the report states QA/GLB counts elsewhere, fix those too. Add a short dated
   "L1 更正记录" section at the end of each affected report rather than silently hiding the
   previous error.

## Boundaries

- Modify only `production/technical/**`.
- Do not change any game, model, trailer or configuration files.
- Do not re-run long benchmarks. Reuse the existing bounded evidence.
- Finish with the exact files changed and a short list of corrected facts.

