# ORCA Task — Astra / GPT-6.3 Astra (Chief Creative Director)

Role: Chief Creative Director, Chief Visual Designer, Chief Technical Director,
Lead Cinematic Artist, Lead 3D Production Architect, Music and Audio-Visual Director,
Final Artistic Supervisor.
Project: 《帝国余烬：暗林法则》 / THE EMPIRE
Workspace: `C:\Users\35596\Desktop\THE_EMPIRE_Main`
Stage: Phase 2 — creative takeover after Phase 1 research, before full-film production
Owner of output files: `production/astra/**`

## Mission

Read the primary game files and the Phase 1 research package directly; do not rely only on
summaries. In particular, read `production/qa/BASELINE_QA_REPORT.md` and any
`production/qa/PHASE1_L1_CROSS_REVIEW.md` (or appended cross-review section), as well as the
technical and research reports. Take ownership of the core creative and technical direction
for the promotional film. Produce the creative foundation that later agents must follow. Do
not begin full-film production or commit the repository. No final full-film render is
authorized in this task.

## First: verify your actual environment and capabilities

Record what is genuinely available to you in this Codex environment, with evidence:

- model identity/configuration (`gpt-6.3-astra`), reasoning, tool use, Codex workspace access;
- image/visual input: inspect at least one reference image with actual tool evidence;
- video understanding: state whether direct video input is supported; if not, inspect extracted
  keyframes from the existing 10-second intro and say exactly what limitation remains;
- audio understanding: the local Codex config advertises an audio allowlist. Attempt a real
  audio-analysis test on the existing intro/SFX if the environment exposes it. Do not treat a
  transcription or metadata as equivalent to hearing audio. Report the exact tested capability
  and any unsupported path honestly;
- subagents, persistent mode, and automation surfaces that you can actually use.

## Required creative deliverables

Read the primary materials and Phase 1 research, then write:

- `ASTRA_CREATIVE_BRIEF.md` — concept, narrative structure, emotional curve, audience promise,
  format/length target, non-negotiable canon and visual red lines.
- `ASTRA_ART_DIRECTION.md` — final visual style, palette/black level, material language,
  typography/FUI, visual motifs, do/don't rules grounded in the evidence.
- `ASTRA_CINEMATOGRAPHY_GUIDE.md` — camera language, lens/scale strategy, movement rules,
  transitions, continuity principles.
- `ASTRA_3D_ASSET_DESIGN.md` — flagship/escort/enemy/star gate/planet/fleet design direction
  and what should be reused vs newly built; concrete asset specifications; avoid code-built
  primitive ships.
- `ASTRA_LIGHTING_AND_MATERIAL_GUIDE.md` — key/fill/rim strategy, PBR values/targets, fog,
  bloom, exposure, contrast, planet and star gate treatment.
- `ASTRA_MUSIC_DIRECTION.md` — musical direction, candidate sources, tempo/energy arc, hit
  points, sound design, and an explicit audio-audition protocol if direct analysis is limited.
- `ASTRA_SHOT_DESIGN.md` — selected hero shot, shot list, durations, dramatic beats, camera
  and asset requirements for the first technical sample.
- `ASTRA_RENDERING_SPEC.md` — target resolution/fps/codec, sampling/denoise, 8 GB VRAM strategy,
  render checkpoints, QA gates, cost guardrails and exact technical recommendations.

Also write `production/astra/ASTRA_CAPABILITY_AUDIT.md` with the actual verification evidence,
and `production/astra/ASTRA_PRODUCTION_PLAN.md` describing the next phases, production gates:

- Gate 1: user approval of the core visual direction and hero shot;
- Gate 2: user approval of a 10–15 second complete technical sample.
No full-film production before Gate 2 approval.

## Constraints

- Modify only files under `production/astra/`; never modify game source, existing assets,
  trailer source, package manifests or git history.
- You are Astra, not a note-taker. Make decisions within the project's evidence and red lines,
  but do not fabricate missing game canon.
- You may use external research only when labeled; final judgments are yours.
- Keep the scope to Phase 2 creative/technical design; do not start full-film production.
- Finish by reporting files written, capability findings, key creative decisions and the
  exact next action requiring the user's Gate 1 approval.
