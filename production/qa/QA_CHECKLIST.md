# QA Checklist — L0/L1 Gate for the 10–15s Technical Sample

Reusable gate for the future 《帝国余烬：暗林法则》 technical trailer sample.
Each line is a check to run before the sample is considered technically sound. Status is
`pass / fail / warn / skipped`; record the command and measured value for every check.
"Missing evidence" is not the same as "fail" — mark a check `skipped` with reason when a
required tool or source asset is absent.

Sources used here: `ffprobe`, `ffmpeg`, `git`, the repo itself. No third-party parsers needed.

---

## L0 — Baseline integrity (run once per baseline)

### Files & source
- [ ] `git status --porcelain` shows a clean (or deliberately documented) tree; note any `M`/`??`.
- [ ] `git rev-parse HEAD` recorded; milestone tags exist for rollback.
- [ ] Required runtime files present: `run_v37.bat`, `build.bat`, `server/game_server.py`, `frontend/index.html`.
- [ ] Build artifacts present or reproducible: `build/empire_core.dll`, `build/empire_cli.exe` (regenerate with `build.bat`).
- [ ] C sources present: `src/combat.c`, `vision.c`, `skill.c`, `alliance.c`, `core.c`, `bot.c`, `bridge_api.c`, `main.c`, `src/skills/*`.
- [ ] Headers present: `include/game_types.h` and all `include/**/*.h`.
- [ ] All ES-module imports and runtime asset URLs resolve to existing files (script or grep; skip `vendor/`).
- [ ] No `.env` committed; only `.env.example` present. Never print credential-bearing values.

### Toolchain
- [ ] `git`, `gcc`, `python3`, `node`, `ffmpeg`, `ffprobe` on PATH (record versions).

### 3D assets (GLB)
- [ ] Every `.glb` parses as valid glTF 2.0 binary (magic `glTF`, JSON + BIN chunks). Script: `production/qa/glb_inspect.py`.
- [ ] Record per file: mesh/material/node/animation counts, total vertices and triangles.
- [ ] `extensionsRequired` empty or explicitly supported (no undeclared Draco/meshopt/WebP dependency).
- [ ] POSITION bounds finite (no NaN/Inf) and within a sane scene envelope.
- [ ] Face budget: live scene total comfortably under the project budget (256 万像素 render budget; triangle counts should stay trivial — current live models are 13.9k–85k tris each).

### Video — `the_empire_title_intro_10s.mp4` (or the sample being gated)
- [ ] Decode test: `ffmpeg -v error -i <file> -f null -` exits 0 with no errors.
- [ ] Resolution/fps/duration exactly as intended: `ffprobe -show_format -show_streams`.
- [ ] Frame count = duration × fps (no missing frames).
- [ ] Audio: if the sample is meant to carry sound, confirm ≥1 audio stream; if silent, state it and plan an audio bed.
- [ ] Color metadata sane for HD (expect `bt709` + limited range; flag `bt470bg`/`yuvj420p`/full-range).

### Audio — SFX (and any music)
- [ ] Every audio file decodes (`ffprobe`; `ffmpeg -f null -`).
- [ ] Peak / true peak < 0 dBFS (no clipping): `ffmpeg -af ebur128=peak=true -f null -`.
- [ ] Integrated loudness recorded per asset; target a consistent mix level (broadcast ref -23 LUFS) before interleave.
- [ ] Confirm whether a **music/soundtrack** asset exists. If not, it is an open trailer blocker, not a code defect.

### Runtime smoke (read-only)
- [ ] `.\build\empire_cli.exe` runs its self-test and exits 0 (67/67 at baseline).
- [ ] `empire_core.dll` loads via `ctypes` (no game state mutated).
- [ ] `python -c "from server import game_server"` imports without side effects.
- [ ] Do **not** leave the WebSocket/HTTP server running after the check.

---

## L1 — Sample-specific gate (the 10–15s technical sample)

### Files & packaging
- [ ] Master file is a single self-contained `.mp4` (or `.mov`) with the exact intended stream layout.
- [ ] Filename encodes version/date; previous renders ignored via `.gitignore` (`trailer/out/*.mp4`).

### Resolution / fps / duration
- [ ] Resolution matches deliverable (project standard 1920×1080).
- [ ] Constant fps (no VFR surprise): `ffprobe -show_streams` `r_frame_rate == avg_frame_rate`.
- [ ] Duration within 10–15 s; exact frame count recorded.

### Decode & continuity
- [ ] Full decode pass with zero errors (`ffmpeg -v error -i <file> -f null -`).
- [ ] No duplicate/dropped frames: `ffmpeg -i <file> -vf mpdecimate -f null -` (report dropped estimate) and/or compare `nb_frames` to duration×fps.
- [ ] Cut points (scene changes) don't clip mid-action; review extracted keyframes at each cut ±2 frames.

### Black levels
- [ ] Per-frame luma stats (`-vf signalstats`): confirm blacks sit at intended level — no unintended full-black freeze unless designed (intro is designed near-black: YAVG ≈ 6.7/255).
- [ ] No lifted black floor on text/title cards unless intended.

### Audio peak / clipping / loudness
- [ ] True peak ≤ -1 dBTP across the whole file (no clipping).
- [ ] Integrated loudness within agreed target (e.g. -23 LUFS ±2 for web; -14 LUFS for loudness-normalized platforms). Record the value.
- [ ] Music bed and SFX balance verified; no channel phase cancellation on mono-downmix (`-ac 1` spot check).

### Asset compatibility
- [ ] All referenced GLBs/textures/fonts resolve and load in the render path (no missing-file console errors).
- [ ] No undeclared compressed texture/decoder dependency (Draco/meshopt/KTX2) unless the renderer loads it.
- [ ] Color space consistent between the intro clip and any new renders (normalize to a single working space).

### Model / face budgets
- [ ] Total live-scene triangle count recorded and under budget (current: flagship 24.0k, escort 13.9k, enemy 24.0k, gate 85.0k tris).
- [ ] Draw calls / materials per model sane (gate has 15 materials — profile if it becomes a hit).
- [ ] No single frame exceeds the project pixel budget (V39: 256 万像素 native before downscale).

### Frame continuity & motion
- [ ] No 0-duration or negative PTS frames.
- [ ] Camera/ship motion is smooth at 30 fps (no teleport/judder) — human review of the sample.

### Subtitle / title assets
- [ ] Title/title-card text present and legible at target size (CN + EN strings).
- [ ] If subtitles are used: encoding is UTF-8, glyphs render, no fallback-font tofu; subtitle timing within safe bounds.
- [ ] Fonts load (`frontend/assets/fonts/*.woff2` present); license/embedding rights confirmed for redistribution.

### Git hygiene
- [ ] `git status` clean or intentional before tagging the sample.
- [ ] Sample/output artifacts excluded from the repo (`.gitignore`).
- [ ] No secrets in committed files; only `.env.example`.

---

## How to use

1. Run the **L0** block whenever the baseline changes (new branch, new assets, new toolchain).
2. Run the **L1** block against every candidate technical sample before Gate 1/Gate 2 approval.
3. Log each check into `production/qa/qa_l0_results.json` with id/status/evidence/measured.
4. Distinguish clearly: `fail` = check ran and the result is bad; `skipped` = check could not run
   (missing tool/source) — a skipped check is never counted as a pass.
