# Baseline QA Report — THE EMPIRE 《帝国余烬：暗林法则》

- Stage: Phase 1 — baseline integrity and L0 automated checks
- QA run: 2026-12-15 (UTC+08:00)
- Workspace: `C:\Users\35596\Desktop\THE_EMPIRE_Main`
- Branch: `feat/v40-training` @ `2a43d80` (short `2a43d80`)
- Owner of output: `production/qa/**` (this directory)
- Verdict: **technically sound enough to serve as a trailer source, with three open gaps
  (no music asset, silent intro video, no in-place render toolchain) that are media/asset
  gaps, not code defects.**

---

## 1. Scope and method

This is an independent, read-only technical audit. It does **not** make artistic judgments. It
answers one question: is the repository and its media assets technically sound enough to be the
source of a trailer?

Method (all non-destructive, no package installs, no game-file edits):

- Git: branch/HEAD/status/log/tags via `git`.
- Inventory: full recursive listing; media discovery by extension.
- References: static analysis of `frontend/*.js` import/load URLs and `index.html` (see
  `production/qa/ref_check.py` → `ref_check.json`).
- 3D: pure-Python GLB parser (no third-party libs) reads header + JSON + BIN chunks
  (`production/qa/glb_inspect.py` → `glb_scan.json`).
- Video: `ffprobe` metadata + `ffmpeg -v error ... -f null -` decode test + per-frame luma via
  `signalstats`.
- Audio: `ffprobe` + `ffmpeg volumedetect` + `ebur128` (integrated loudness + true peak).
- Runtime smoke: `build\empire_cli.exe` self-test, `ctypes` DLL load, dry `game_server` import.
- Verification media: keyframes and a 3 s clip extracted to `production/qa/` (frames/, intro_clip).

Evidence artifacts written under `production/qa/`: `glb_scan.json`, `ref_check.json`,
`qa_l0_results.json`, `glb_inspect.py`, `ref_check.py`, `frames/*.png`, `intro_clip_4s_7s.mp4`.

---

## 2. File integrity

### 2.1 Git state

| Item | Value |
|---|---|
| Current branch | `feat/v40-training` |
| HEAD | `2a43d80` (V40: guided training arena + spectator camera) |
| Branches | `feat/v38-deep-space`, `feat/v39-clarity`, `feat/v40-training`, `main` |
| Tags | `v0.1-stargate-ui`, `v37-original`, `v37-main` |
| Working tree | **not clean** — `M AGENTS.md` (99 insertions uncommitted), `?? production/` (untracked) |

The uncommitted `AGENTS.md` and untracked `production/` are workspace-config/orchestration
artifacts, not game code. Git hygiene item only (see findings L1).

### 2.2 Required files

All required source/runtime files are present:

- Launchers: `run_v37.bat`, `run_game.bat`, `run_demo.bat`, `build.bat`, `Makefile`.
- Server: `server/game_server.py` (imports clean; `main()` guarded by `__main__`).
- C core: `src/` 14 `.c` files (incl. `src/skills/` 6 files) and `include/` 16 headers —
  matches the README four-engineer split (`combat.c`, `vision.c`, `skill.c`, `alliance.c`).
- Frontend: `index.html` + 17 first-party `.js` + 4 `.css`, `vendor/three` (module + 13 addon files),
  `assets/fonts` (2 woff2), `assets/sfx` (5 mp3), `assets/veil.jpg`, `models` (4 glb).
- Build artifacts: `build/empire_core.dll`, `build/empire_cli.exe`.
- Trailer scaffold: `trailer/` Remotion project (package.json, `src/Composition.tsx`, etc.).

### 2.3 Broken / contradictory references

- **No broken references.** All 25 static import/asset references resolve (the checker's single
  "missing" hit is the `./models/${config.file}` template literal; the three underlying models
  `flagship_hero.glb`, `escort_hero.glb`, `enemy_cruiser.glb` all exist).
- **Doc drift (minor):** README claims `frontend/` holds 42 files; actual first-party count is 31
  (+13 under `vendor/`). Historical, not a runtime issue.
- **Port drift (minor):** `server/game_server.py` docstring/defaults say ports 8765/8766, while
  `README.md` and `run_v37.bat` use 19765/19766. The launcher overrides correctly, so the running
  game is unaffected; only the module defaults are stale.
- **Archive consistency (OK):** the three `archive/models/*.glb` (stargate_hero, stargate_wing_user,
  title_empire_strokes) are present, parse fine, and are **not** referenced by the live frontend —
  consistent with README's "historical models" note. The live title builds "THE EMPIRE" letterforms
  from JS data (`LETTER_STROKES` in `title_fleet_3d.js`), not from `title_empire_strokes.glb`.

---

## 3. 3D assets (GLB)

Parsed all 7 GLB files with a pure-Python binary parser (header, JSON chunk, BIN chunk). All parse
as valid glTF 2.0, self-contained, no external buffers, no Draco/meshopt/compression dependencies.

| File | Meshes | Materials | Nodes | Verts | Tris | Animations |
|---|---|---|---|---|---|---|
| `frontend/models/flagship_hero.glb` | 1 | 1 | 2 | 19,646 | 23,999 | 0 |
| `frontend/models/escort_hero.glb` | 1 | 1 | 2 | 12,166 | 13,886 | 0 |
| `frontend/models/enemy_cruiser.glb` | 1 | 1 | 2 | 19,525 | 24,000 | 0 |
| `frontend/models/gate_v37.glb` | 7 | 15 | 28 | 161,070 | 84,960 | 0 |
| `archive/models/stargate_hero.glb` | 2 | 1 | 2 | 28,398 | 30,132 | 0 |
| `archive/models/stargate_wing_user.glb` | 1 | 1 | 1 | 53,367 | 49,034 | 0 |
| `archive/models/title_empire_strokes.glb` | 29 | 1 | 29 | 29,377 | 44,344 | 0 |

Notes / anomalies:

- **No animation clips in any GLB.** Title/fleet motion is code-driven (JS), so a trailer cannot
  pull canned clips from the GLBs; motion must be captured live or re-animated in the trailer tool.
- **Face budgets are healthy.** Live scene ≈ 147k triangles across four models (gate dominates at
  85k with 15 materials). Well within WebGL/real-time budget; the V39 256 万像素 render budget is
  the binding constraint, not triangle count.
- `gate_v37.glb` has 15 materials and 28 nodes — the most complex asset; worth profiling if it
  becomes a per-frame cost in the trailer render.
- POSITION bounds are finite everywhere (no NaN/Inf); no obvious mesh anomalies.

---

## 4. Video / audio

### 4.1 `the_empire_title_intro_10s.mp4`

| Property | Value |
|---|---|
| Container | QuickTime/MOV (isom) |
| Video codec | H.264 High, level 4.0, 8-bit |
| Resolution / fps | 1920×1080, 30.0 fps constant |
| Duration / frames | 10.000 s / 300 frames |
| Bitrate | ~2785 kb/s (file 3,480,960 B) |
| Audio | **none (1 stream only — silent)** |
| Color metadata | `color_space=bt470bg`, `color_range=pc` (full), `pix_fmt=yuvj420p` |
| Decode test | `ffmpeg -v error -i ... -f null -` → exit 0, zero errors |
| Luma (signalstats, 300 frames) | YAVG min 0.2, max 7.8, mean 6.7 (8-bit) |

Keyframes extracted for verification: `frames/intro_0_5s.png` (68 KB, near-black fade-in),
`frames/intro_5_0s.png`, `frames/intro_9_5s.png` (both ~1.1 MB, full frame). A 3 s clip
`intro_clip_4s_7s.mp4` was also decoded cleanly.

Findings:

- **Silent intro (medium).** The video has no audio stream; reusing it in a trailer requires an
  audio bed (SFX + music) to be laid on separately.
- **Color metadata anomaly (medium).** `bt470bg` (SD PAL primaries) + full range + `yuvj420p` is
  non-standard for a 1080p delivery. Most players ignore it, but a strict color pipeline or a
  compositor that honors the tag could shift colors. Recommend re-tagging to `bt709`/limited or
  explicitly normalizing when compositing.
- **Very dark by design (info/warn).** Mean luma ≈ 6.7/255 with near-black frames (min 0.2). This
  matches the "纯黑渐亮" title aesthetic; for the trailer sample, confirm blacks are not crushed
  or lifted on the target display.

### 4.2 SFX (`frontend/assets/sfx/`)

All 5 decode cleanly (mp3, 44.1 kHz, stereo, 128 kbps).

| File | Duration | Mean vol | Max/True peak | Integrated loudness |
|---|---|---|---|---|
| `alert_protocol.mp3` | 2.20 s | -15.8 dB | -1.5 dBFS | -10.6 LUFS |
| `engine_ignite.mp3` | 2.48 s | -17.0 dB | -1.2 dBFS | -14.2 LUFS |
| `explosion.mp3` | 2.00 s | -17.5 dB | -2.3 dBFS | -17.7 LUFS |
| `laser_fire.mp3` | 1.20 s | -28.7 dB | -9.3 dBFS | -22.6 LUFS |
| `shield_on.mp3` | 1.36 s | -21.1 dB | -2.7 dBFS | -12.4 LUFS |

- **No clipping** anywhere (all true peaks ≤ -1.2 dBFS).
- **Loudness is hot** (integrated -10.6 to -22.6 LUFS vs -23 LUFS broadcast reference) and
  `laser_fire` is ~10 dB quieter than the rest. Normal for game SFX, but a trailer mix needs gain
  staging / loudness normalization before interleave.

### 4.3 Music

- **No music asset exists.** Recursive search for `music|bgm|theme|soundtrack|ambient|ost`
  filenames and code references returned nothing but SFX and incidental shader/vendor matches.
  This is the single biggest trailer-readiness gap (finding H1).

---

## 5. Runtime smoke check (read-only)

| Check | Result |
|---|---|
| C core self-test `build\empire_cli.exe` | exit 0; **67/67 tests pass** (star-map clearance, target selection, skill interfaces, AI reaction delay, kill-inheritance, etc.) |
| `empire_core.dll` via `ctypes` | loads OK |
| `from server import game_server` | imports OK, no side effects (server not started) |
| `server/game_server.py` syntax | `ast.parse` OK |

No long-lived server was started; nothing was left running.

---

## 6. Findings table

| ID | Severity | Finding | Evidence | Next action |
|---|---|---|---|---|
| H1 | High | No music/soundtrack asset exists (only 5 SFX) | recursive search: none | Source/license a music bed before Gate 1 |
| H2 | Medium | `the_empire_title_intro_10s.mp4` is silent (no audio stream) | ffprobe `nb_streams=1` | Lay SFX + music under it for the trailer |
| M1 | Medium | Intro mp4 color metadata non-standard (`bt470bg`/full-range/`yuvj420p`) | ffprobe | Re-tag to bt709/limited or normalize in compositing |
| M2 | Medium | SFX loudness hot (-10.6…-22.6 LUFS) and uneven (laser ~10 dB low) | ebur128 | Gain stage + loudness-normalize in mix |
| M3 | Medium | Trailer tooling (Remotion) scaffold has no `node_modules`, `remotion` CLI absent | `Test-Path`, `Get-Command` | `npm install` (outside this task's constraints) before rendering |
| L1 | Low | Working tree not clean (`M AGENTS.md`, `?? production/`) | `git status` | Commit/ignore before tagging a sample |
| L2 | Low | README "42 frontend files" vs actual 31 first-party | listing | Update README or ignore (historical) |
| L3 | Low | Port doc drift 8765/8766 vs 19765/19766 | game_server.py vs README/run_v37.bat | Align module defaults/docstring |
| L4 | Low | Archive GLBs unused by live frontend (title strokes GLB superseded by JS letterforms) | grep/ref_check | Leave as archive; do not delete |

No **blocker** defects were found: nothing in the repo is corrupt, missing-but-referenced, or
non-decoding. The open items above are media/asset gaps and hygiene, not broken code.

---

## 7. Next actions (handoff, not QA decisions)

1. **Music** — the hard gap. Confirm sourcing/licensing before the trailer audio bed is built.
2. **Intro clip** — decide whether to reuse the 10 s title intro as-is (re-tag color, add audio)
   or re-render it from the live title screen.
3. **Render toolchain** — authorize `npm install` in `trailer/` (Remotion) or pick another render
   path, so the 10–15 s technical sample can actually be produced in-repo.
4. **Sample gate** — apply `production/qa/QA_CHECKLIST.md` L1 to the first technical sample before
   Gate 1/Gate 2 approval.

---

*Files written: `production/qa/BASELINE_QA_REPORT.md` (this file), `production/qa/QA_CHECKLIST.md`,
`production/qa/qa_l0_results.json`, plus evidence `glb_scan.json`, `ref_check.json`,
`glb_inspect.py`, `ref_check.py`, `frames/*.png`, `intro_clip_4s_7s.mp4`.*

---

> **Phase 1 L1 Cross-Review**: see `production/qa/PHASE1_L1_CROSS_REVIEW.md` — independent
> re-check of the Phase 1 research/technical reports against the repository. Recommendation:
> **READY WITH RESERVATIONS** (correct the `gate_v37.glb` face-count contradiction, then hand off).
