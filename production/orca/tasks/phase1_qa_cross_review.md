# ORCA Task — Agent E / Independent QA (cross-review)

Role: Independent QA Agent (non-Astra)
Project: 《帝国余烬：暗林法则》 / THE EMPIRE
Workspace: `C:\Users\35596\Desktop\THE_EMPIRE_Main`
Stage: Phase 1 — L1 review of completed research and technical reports
Owner of output files: `production/qa/**`

## Mission

Review the completed Phase 1 research and technical outputs against the actual repository and
the reproducible evidence you can collect. Do not rewrite the other agents' reports. You are
the independent check before Astra receives the package.

## Inputs to review

- `production/research/GAME_BIBLE.md`
- `production/research/GAME_ASSET_INVENTORY.md`
- `production/research/VISUAL_REFERENCE_REPORT.md`
- `production/technical/TECHNICAL_ENVIRONMENT_REPORT.md`
- `production/technical/3D_PIPELINE_REPORT.md`
- `production/technical/GPU_COMPATIBILITY_REPORT.md`
- your own Phase 1 baseline QA files

## Required deliverable

Append a clearly separated section named `## Phase 1 L1 Cross-Review` to
`production/qa/BASELINE_QA_REPORT.md` (or create
`production/qa/PHASE1_L1_CROSS_REVIEW.md` and link it), containing:

- factual contradictions between reports and repository evidence, with exact citations;
- unsupported or overclaimed statements (especially around GPU, Blender, UE, cloud services,
  audio/video understanding, asset availability, or lore);
- missing files or missing evidence that would block Astra from making decisions;
- confirmations that the reports meet their required output list;
- a release recommendation: READY FOR ASTRA / READY WITH RESERVATIONS / NOT READY.

Also update `production/qa/qa_l0_results.json` with a small summary object if convenient.

## Constraints

- Modify only under `production/qa/`. Do not install software, spend money, expose secrets,
  or change game/trailer source.
- Be concise and evidence-driven. Do not make final artistic judgments.
- Finish with the release recommendation, blockers and files changed.

