# ORCA Task — Agent E / Independent QA

Role: Independent QA Agent (non-Astra)
Project: 《帝国余烬：暗林法则》 / THE EMPIRE
Workspace: `C:\Users\35596\Desktop\THE_EMPIRE_Main`
Stage: Phase 1 — baseline integrity and L0 automated checks
Owner of output files: `production/qa/**`

## Mission

Independently establish whether the current repository and media assets are technically sound
enough to serve as the source for a trailer. You do not make final artistic judgments; report
facts, defects, severity and reproducible evidence.

The repository, README, manuals and current branches may disagree because archive material is
historical. Check what is actually present. Do not modify game files and do not install
packages. Write only under `production/qa/`, including any temporary frames or logs.

## Required deliverables

1. `production/qa/BASELINE_QA_REPORT.md`
   - Scope and method.
   - File integrity: required source/runtime files present; git branch/status; broken or
     contradictory references where relevant.
   - 3D assets: parse GLB headers/chunks, report scene/mesh/material/animation counts and basic
     dimensions if you can do so without third-party parsers; note any obvious anomalies.
   - Video/audio: ffprobe metadata, decode test of `the_empire_title_intro_10s.mp4`, audio
     stream/peak information for the 10-second intro and SFX, and whether any music asset
     exists. Extract representative keyframes/short clips only for verification.
   - Runtime smoke check where feasible without mutating the repository (read-only checks;
     do not start long-lived servers and leave them running).
   - Findings table with severity (blocker/high/medium/low) and next action.

2. `production/qa/QA_CHECKLIST.md`
   - Reusable L0/L1 gate checklist for the future 10–15 second technical sample: files,
     resolution/fps/duration, black levels, audio peak/clipping/loudness, decode, asset
     compatibility, model/face budgets, frame continuity, subtitle/title assets, git hygiene.

3. `production/qa/qa_l0_results.json`
   - Machine-readable results: check id, status (pass/fail/warn/skipped), evidence/command,
     measured value.

## Constraints

- Modify only files under `production/qa/`.
- Do not print secrets or environment values that could contain credentials.
- Do not perform destructive actions, do not stop unrelated processes, do not install tools.
- Clearly distinguish missing evidence from a failed check.
- Finish by reporting files written, blockers, and the highest-risk technical issues.

