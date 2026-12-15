# ORCA Task — Agent A / Gemini

Role: Game Lore and Visual Research Specialist
Project: 《帝国余烬：暗林法则》 / THE EMPIRE
Workspace: `C:\Users\35596\Desktop\THE_EMPIRE_Main`
Stage: Phase 1 — evidence gathering only
Owner of output files: `production/research/**`

## Mission

Build a complete, evidence-based research package for the promotional-film project so that
GPT-6.3 Astra can take over creative direction in Phase 2. You are a researcher, not the
director. Do not author final art direction, shot design, or technical architecture.

The repository is the authority. Read the README, AGENTS.md, PIPELINE.md, V37.md, V38.md,
archive material, manuals, source code, frontend code, scripts, trailer files, media metadata
and existing reference images. Distinguish current V40 implementation from historical archive
claims. If a claim is not supported by a file, mark it as unverified instead of inventing it.

## Required deliverables

Write these files, in Simplified Chinese with unambiguous technical terms:

1. `production/research/GAME_BIBLE.md`
   - Premise, world rules, factions, conflict, progression/win condition, game modes, controls
     and systems only when evidenced.
   - Canonical terminology and visual motifs (star gate, flagship, escort, enemy cruiser,
     planets, fog, Alliance/Protocol Zero, skills) with exact source citations.
   - A short "confirmed / historical / unknown" section.

2. `production/research/GAME_ASSET_INVENTORY.md`
   - Every existing 3D model, image, texture, planet image, font, sound effect, video and music
     asset that can support the film, with path, type, byte size, dimensions/duration where
     measurable, and intended use as documented.
   - Note missing/weak coverage (e.g. no music found, if true) without prescribing the final
     artistic solution.
   - Mention relevant git tags/branches only if they clarify asset provenance.

3. `production/research/VISUAL_REFERENCE_REPORT.md`
   - Analyze the supplied reference images and the 10-second intro video with concrete visual
     observations: composition, exposure, black level, palette, material response, camera
     movement, titles, rhythm. Use the files rather than assumptions. You may extract frames
     into `production/research/extracted_frames/` for evidence.
   - Research a small, relevant set of external science-fiction game/cinematic references for
     a game trailer (e.g. EVE Online, Homeworld, Dune, Prometheus and comparable material).
     Clearly label external references as research, not as canon or final direction.
   - Flag any contradictions in the project's own constraints, for example Adobe use in
     `PIPELINE.md` versus the handover ban on Adobe.

## Constraints

- Modify only files under `production/research/`. Never change game source, assets, trailer
  files, git history or configuration.
- Do not install large software, do not access or print credentials, do not upload private
  game assets to external services.
- Do not make final aesthetic choices on behalf of Astra.
- Cite evidence as `path:line` or `path` plus a concrete observation. Use ffprobe/ffmpeg only
  for local inspection.
- Finish by reporting the paths you wrote, key findings, open questions and any failures.

