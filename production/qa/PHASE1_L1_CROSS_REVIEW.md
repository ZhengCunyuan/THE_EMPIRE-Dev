# Phase 1 L1 Cross-Review — THE EMPIRE 《帝国余烬：暗林法则》

- **Reviewer**: Agent E / Independent QA (non-Astra)
- **Reviewed inputs**: `production/research/GAME_BIBLE.md`, `GAME_ASSET_INVENTORY.md`,
  `VISUAL_REFERENCE_REPORT.md`, `production/technical/TECHNICAL_ENVIRONMENT_REPORT.md`,
  `3D_PIPELINE_REPORT.md`, `GPU_COMPATIBILITY_REPORT.md`, plus the Phase 1 QA baseline
  (`BASELINE_QA_REPORT.md`, `QA_CHECKLIST.md`, `qa_l0_results.json`).
- **Method**: independent re-measurement against the live repository. Read-only. New evidence
  artifacts: `production/qa/blender_probe_gate.py` (Blender 5.3.1 GLB import probe). No game or
  trailer source was modified.

> Scope note: this review checks **factual accuracy and internal consistency**, not artistic
> merit. Where a "contradiction" is really two reports measuring the same object on a different
> basis (e.g. glTF accessor bounds vs Blender object bbox), it is labelled as such.

---

## 1. Factual contradictions (with citations)

### C1 — MAJOR: `gate_v37.glb` face/vertex count is stated two ways and one number is not reproducible

Two report families disagree by a factor of **4.35×** on the star gate's size:

| Source | verts | tris |
|---|---|---|
| `GAME_ASSET_INVENTORY.md:17` (research) | 161,070 | **84,960** |
| `BASELINE_QA_REPORT.md:94` (QA) | 161,070 | **84,960** |
| `3D_PIPELINE_REPORT.md:35` (technical) | 703,796 | **369,832** |
| `GPU_COMPATIBILITY_REPORT.md:58,62` (technical) | — | **369,832** ("26 Mesh, 15 材质") |

Independent re-verification (two methods):

- Pure-Python glTF parser (`production/qa/glb_inspect.py` → `glb_scan.json`): reads the glTF
  accessor index counts directly → **7 meshes, 64 primitives, 161,070 verts, 84,960 tris**.
- Blender 5.3.1 import probe (`production/qa/blender_probe_gate.py`): import yields **28 objects /
  26 mesh objects**, but only **7 unique mesh data blocks**, totalling **161,070 verts / 84,960
  tris**. Summed across all 26 instance objects the triangle count is **369,832**.

Conclusion / root cause:

- **84,960 tris is the correct asset size.** It is what the GLB actually stores; both independent
  methods agree.
- **369,832 tris is the mirrored-double-gate instance total.** The GLB stores 7 unique meshes
  (Backbone, Arm carrier, Field frame, Mantle, Yoke, Crown, Auxiliary) and instantiates them across
  26 scene objects (e.g. `Induction arch 01..05` × `.001`, `Solid core`/`.001`, `Yoke | near|far`
  × `.001`). Blender expands the instances, so the *renderer* really does process 369,832 triangles.
- **"703,796 verts" in `3D_PIPELINE_REPORT.md:35` is not reproducible.** Blender gives 161,070
  (unique) or 373,376 (instance-sum); neither equals 703,796. This figure must be corrected or
  given a measurement basis.

Impact: the technical reports repeatedly call the gate a "37 万面硬表面模型"
(`3D_PIPELINE_REPORT.md:49,96`), which overstates the asset by 4.35× and contradicts the
inventory and QA baseline. For Astra's Blender hero-shot planning the two numbers mean different
things: **84,960 = asset budget; 369,832 = full mirrored scene budget.** Both render comfortably in
8 GB VRAM, but the package must not hand Astra two contradictory "the model has N faces" numbers.

### C2 — MINOR: baseline QA undercounts C sources

`BASELINE_QA_REPORT.md:60` and `qa_l0_results.json` (L0-005) state "`src/` 14 `.c` files (incl.
`src/skills/` 6 files)". Actual recursive listing: **15 `.c` files — 8 top-level
(`alliance, bot, bridge_api, combat, core, main, skill, vision`) + 7 under `src/skills/`
(`skill_registry`, `sk_control`, `sk_defense_mobility`, `sk_offense`, `sk_passive_stats`,
`sk_recon`, `sk_summons`)**. Self-correction to the QA baseline.

### C3 — MINOR: baseline QA miscounts frontend first-party `.js`

`BASELINE_QA_REPORT.md:63` says "17 first-party `.js`". Actual root-level `frontend/*.js` = **14**
(`battle_effects, cockpit, firmament, game_client, lighting, orbital_bodies, renderer, sfx,
shipyard, squadrons, tactical, title_fleet_3d, training, transit`). The baseline's own
"31 first-party files" total (L0-012) is consistent with 14 `.js` (1 html + 14 js + 4 css + 2
fonts + 5 sfx + 1 veil.jpg + 4 glb = 31), so "17" is the error.

### C4 — MINOR: `CHECK(...)` count off-by-one

`GAME_BIBLE.md:157` says "`src/main.c` 含 68 处 `CHECK(...)` 断言". The 68 matches include the
`#define CHECK(cond, msg) ...` macro at `src/main.c:25`; the actual **invocation count is 67**,
matching the self-test's "67 / 67 项测试通过" (`build/empire_cli.exe`, exit 0).

### C5 — MINOR: bounding-box basis is inconsistent and unlabelled

`GAME_ASSET_INVENTORY.md` (flagship `[0.457, 0.389, 1.002]`, gate `[9.756, 9.273, 10.846]`) reports
glTF POSITION accessor spans; `3D_PIPELINE_REPORT.md:32,35` reports Blender object bbox
(flagship `(2.099, 4.600, 1.784)`, gate `(22.708, 11.536, 9.273)`). These are different spaces
(node scale ~4.6× + axis reorder, cf. `stargate_hero` where the same three numbers appear with Y/Z
swapped). Neither is false, but neither states its basis, so the two tables read as contradicting
ship/gate scale. Astra should use one canonical basis (glTF local bounds) for asset dimensions.

### C6 — MINOR: `stargate_wing_user.glb` vertex drift

`GAME_ASSET_INVENTORY.md:26` says 53,367 verts; `3D_PIPELINE_REPORT.md:37` says 53,347. The GLB
parser value is **53,367** (authoritative). 20-vertex transcription drift in the technical report.

---

## 2. Unsupported or overclaimed statements

### 2.1 GPU / Blender

- **Hardware facts are CONFIRMED** by independent re-measure (`nvidia-smi`):
  `NVIDIA GeForce RTX 5060 Laptop GPU`, driver `616.56`, `8151 MiB` VRAM, `compute_cap 12.0`
  (`sm_120`). Matches `GPU_COMPATIBILITY_REPORT.md:20-21`.
- **Cycles OPTIX/CUDA discovery is plausible but not fully re-run here.** The hardware and CUDA
  driver are confirmed; my minimal device-enumeration probe did not list devices, so I do not
  re-certify the OPTIX/CUDA device table (`GPU_COMPATIBILITY_REPORT.md:38-39`). No contradiction
  found; treat as "verified by the report author, hardware corroborated".
- **Performance extrapolation is properly flagged, not overclaimed.** `GPU_COMPATIBILITY_REPORT.md:69`
  ("2–8 s/frame … 4–16 min") is explicitly marked an engineering assumption needing Phase 2
  calibration. Accept as a planning estimate, not a measurement.

### 2.2 Unreal Engine / cloud services

- **UE "not installed (25-byte config only)"** (`TECHNICAL_ENVIRONMENT_REPORT.md:85`) is consistent
  with the disk figures and absence of `UnrealEditor.exe`; no overclaim. (No full-disk rescan was
  performed by this review.)
- **Cloud claims are correctly scoped.** `GPU_COMPATIBILITY_REPORT.md:88-97` limits itself to
  locally verifiable configuration (GCP SDK present, no project set; Colab/AMD absent) and does not
  query billing/quotas. No overclaim; the "local-first, cloud = Gate 2+ overflow" conclusion follows
  from the evidence.

### 2.3 Audio / video understanding

- The intro video being silent (`nb_streams=1`), `yuvj420p`/full-range/`bt470bg`, 1920×1080/30 fps/
  300 frames/10.00 s is **re-confirmed by `ffprobe`** and consistent across all reports.
- "No music/BGM, only 5 SFX" is **confirmed** (recursive search + `qa_l0_results.json` L0-011).
- `title_bg.mp4` and `deep_milkyway_4k.jpg` claimed to exist only in tag `v37-original` are
  **confirmed present** via `git show v37-original:<path>`. The inventory's note that the
  "4K"-named image is actually 1344×756 is a correct correction, not an overclaim.

### 2.4 Asset availability / lore

- "20 skills implemented vs in-game text '18 种禁断科技'" is **correct and already flagged** by both
  `GAME_BIBLE.md:21` and `VISUAL_REFERENCE_REPORT.md:103`; `src/skills/skill_registry.c` enumerates
  20 `SKILL_*` ids (+`SKILL_NONE`). Not an overclaim; good handling.
- Escort budget contradiction (`PIPELINE.md:14` says ≤8,000; `escort_hero.glb` is 13,886) is
  **correctly cited** by `GAME_ASSET_INVENTORY.md:19` and `3D_PIPELINE_REPORT.md:52`.
- "No `public/models/` directory" (`PIPELINE.md:17` vs reality) is **confirmed**.
- `MAX_LEVEL=5` (`src/skill.c:31`), `Three.js r170` (`frontend/vendor/three/build/three.module.js:6`),
  6/14/6 fleet-planet-system constants (`include/game_types.h:20-24`) are all **confirmed**, so the
  GAME_BIBLE numerical tables are sound.

---

## 3. Missing files / missing evidence that would block Astra

These are genuine project gaps (correctly surfaced by the reports), listed with their blocking
effect on Phase 2 decisions:

1. **Music / soundtrack — none.** No BGM anywhere in the tree or `v37-original` tag (only 5 SFX +
   a 5.17 s ambient track inside the historical `title_bg.mp4`). Blocks the trailer audio bed
   (finding H1).
2. **VO / narration — none.** `PIPELINE.md:43,73` plan "帝国 AI 战术播报" but there is no voice
   file or script in the repo. Blocks VO planning.
3. **No V37–V40 gameplay footage.** Only the 10 s v29 title intro exists; no combat/transit/skill
   capture. Blocks selection of real-machine shots; Astra must choose the capture route (WebGL
   frame-step vs live recording).
4. **`trailer/node_modules` absent** (Remotion scaffold only). Blocks any render until `npm ci` is
   authorized (constraint was no installs in Phase 1).
5. **`frontend/assets/vfx/` absent** though referenced by `PIPELINE.md:72`. Blocks the planned
   pre-rendered VFX source path.
6. **Gate face-count reconciliation (C1) is itself missing evidence** — Astra needs one corrected,
   canonical number before sizing the Blender hero-shot budget.
7. **No `.env` / Tripo3D–Meshy API keys** — blocks *re-generating* assets, but is non-blocking under
   the reuse-first approach; noted only for completeness.

---

## 4. Confirmations — required output list coverage

Each report was checked against its dispatch spec (`production/orca/tasks/*.md`):

- `GAME_BIBLE.md` — **meets**. Premise/lore, world/factions, rules/win condition, modes/controls,
  canonical motifs, and a confirmed/historical/unknown section, all with `path:line` citations.
- `GAME_ASSET_INVENTORY.md` — **meets**. Full 3D/image/font/sfx/video/music inventory with
  path/type/bytes/dimensions/duration + gap analysis + git-tag provenance.
- `VISUAL_REFERENCE_REPORT.md` — **meets**. Concrete visual analysis of references + 13 intro frames
  + external references clearly labelled as research + constraint-conflict list.
- `TECHNICAL_ENVIRONMENT_REPORT.md` — **meets**. OS/CPU/RAM/disk/shell/Python/Node/FFmpeg/Git/
  OpenCV/Blender/UE/ComfyUI/HyperFrames/Remotion/browser/WebGL + Codex/Gemini/Antigravity, with
  versions and paths and explicit gaps.
- `3D_PIPELINE_REPORT.md` — **meets**. 4-route comparison + scripts/GLB audit + Blender load
  verification + asset flow + camera/render boundary + VCS rules + automation interface.
- `GPU_COMPATIBILITY_REPORT.md` — **meets**. GPU/VRAM/driver/CUDA/OptiX + Cycles discovery + bounded
  render test + local-vs-cloud + render-job interface + 8 GB constraints.

Caveat: "meets the output list" is about completeness/structure, not about C1–C6 accuracy; the
technical reports still need the corrections in §1.

---

## 5. Release recommendation

### READY WITH RESERVATIONS

The package is evidence-driven, correctly separates V40 implementation from historical archive,
and already flags the important project-internal conflicts (Adobe ban vs `after-effects-mcp`,
`UnrealBloomPass` in battle, port drift, 18-vs-20 skills, escort budget). The open blockers
(music, VO, render toolchain, no gameplay footage) are genuine media/asset gaps, **not** report
defects. Astra can proceed, on these reservations:

1. **Correct C1 before handoff** — reconcile `gate_v37.glb` to 84,960 tris (asset) / 369,832 tris
   (mirrored scene), and fix or justify the unreproducible "703,796 verts" in
   `3D_PIPELINE_REPORT.md:35` and the "37 万面" wording.
2. **Apply the C2/C3/C6 self-corrections** to the QA baseline and technical report (15 `.c` / 7
   skills; 14 first-party `.js`; 53,367 verts).
3. **Treat music and VO as unconfirmed requirements**, not as existing assets.
4. **Authorize `npm ci`** (or an equivalent render path) before any Phase 2 render work.

---

## 6. Blockers and files changed

- **Blockers for Astra (assets, not report defects):** music, VO, render toolchain, gameplay footage.
- **Report defects to fix:** C1 (gate face count), C2/C3 (QA baseline counts), C6 (vert drift).
- **Files changed (all under `production/qa/`):**
  - `production/qa/PHASE1_L1_CROSS_REVIEW.md` — this review (new).
  - `production/qa/BASELINE_QA_REPORT.md` — added link to this review (footer).
  - `production/qa/blender_probe_gate.py` — new reproducible evidence (Blender 5.3.1 GLB probe).
  - `production/qa/qa_l0_results.json` — added `l1_cross_review` summary object.
