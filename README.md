<div align="center">

<img src="defense_ppt/assets/stargate_hero.jpg" alt="THE EMPIRE — a fleet crossing the ringed capital" width="100%">

# THE EMPIRE · 帝国余烬：暗林法则

**A real-time 3D space strategy arena — C simulation kernel, Python bridge, Three.js front end.**

[Play the game](#quick-start) · [V4 final film (164 s)](https://github.com/ZhengCunyuan/THE_EMPIRE-Dev/releases/tag/v4.0-final) · [AI guide](AI_GUIDE.md)

</div>

## What is THE EMPIRE?

THE EMPIRE is a complete, playable space-survival strategy game built as a four-person course-design project at Nanjing University. Six AI fleets are dropped into a star arena cut off by the Dark Forest mist. They can see each other only at close range, forge up to three-way temporary alliances, and share skills — until the **Protocol Zero** forces the last alliance to turn on itself.

- **Six AI fleets** fight, negotiate and betray in a seeded six-system arena.
- **20 active/passive skills** and a relic-based resource economy; kills steal the victim's abilities.
- **27-step interactive training** plus spectator/fog-of-war tooling.
- **Real-time 3D presentation**: stargate/title scene, 3D ships, rings, planets, tactical HUD and cockpit UI.
- **A 164-second 1080p film** made from the actual game with an AI-native production pipeline.

The game logic is real C: `src/combat.c` (movement, rotating lasers), `vision.c` (fog and detection), `skill.c` (relics and resources), `alliance.c` (alliances and the endgame rupture). Python bridges to the C library over ctypes and serves the browser; Three.js r170 renders the 3D layer.

## Final film — V4 (164 s, 1080p24)

[**Watch / download the release →**](https://github.com/ZhengCunyuan/THE_EMPIRE-Dev/releases/tag/v4.0-final)

| | |
|---|---|
| **Master** | `THE_EMPIRE_PROMO_1080p_V4_164s.mp4` |
| **Spec** | 1920×1080 · 24 fps CFR · 3936 frames · 164.000 s · H.264 High L4.2 + AAC-LC 48 kHz stereo · −16.0 LUFS · TP −1.1 dBFS |
| **Size · SHA-256** | 234,970,295 B · `2B3A900CDB7769148C5854467D0766D4A8771B4AF670DE34629291B34DCF75AD` |

V4 combines a 44 s **V4 Aurora** opening (procedural 3D planet, orbital wheel, ship, catastrophe and rebuilt galaxy) with the 120 s **V3** body (real gameplay capture, source-code split screens, 3D victory screen, `RULE THE GALAXY!`) and a 164 s symphonic score. Public credits are anonymized to **THE EMPIRE 项目组**.

The release also contains: V4 contact sheet, the 44 s silent opening master, the editable Aurora opening project, the full score WAV, and the defense deck. The production media tree (render frames, caches, raw EXRs) stays local; source, docs and the AI workflow are here.

Note: the V3 score is a Lyria 4 orchestral master (three candidate takes; no synthesized overlays). No narration, no vocals, no external copyrighted footage. See the release notes for provenance.

## How this was built — an AI-native pipeline

I used **GPT/Codex as an engineering and creative partner** across the whole project, while keeping every engineering claim testable.

- **GPT/Codex** — architecture/design discussions, C/Python/JS code iteration, prompt engineering, review-loop design, documentation, and the `AI_GUIDE.md` handoff.
- **Gemini + Antigravity agents** — image/video generation, independent art-direction critiques, audio review (Gemini scored the final score **9.1/10**) and implementation checks.
- **Google Flow Music (Lyria 4)** — the symphonic score and earlier candidate takes.
- **Blender 5.3 + Cycles** — the V4 Aurora opening (procedural volumetrics, high-detail geometry, layered optics).
- **Three.js / WebGL2 code generation** — the rebuilt 3D galaxy and motion graphics; **Playwright/CDP** — deterministic 60 fps gameplay capture; **FFmpeg** — final assembly and QA.
- **Review gates G0–G4** — independent reviewer, P0/P1/P2 triage, frame-exact checks, contact sheets and hashes.

The key artifact for working with AI is [`AI_GUIDE.md`](AI_GUIDE.md): one compact entry point containing the project state, hard constraints, file map, token/reading budget and rebuild commands. It is the contract I use to keep agentic work focused, reproducible and cheap in context.

### What I personally focus on

Game systems (C core, combat/file I/O), tooling and the **AI-native production layer**: turning vague creative direction into a testable pipeline — storyboards/prompts, model routing, an explicit standards document, automated QA, and final cut assembly. The four-person team built the course project together; public artifacts credit the team as **THE EMPIRE 项目组**.

## Quick start

Requirements: Windows, GCC (MinGW), Python 3, a WebGL 2 browser. No npm required.

```powershell
.\build.bat          # compile the C kernel / CLI
.\run_v37.bat        # launch the local server + game
# open http://127.0.0.1:19765/   (WebSocket: 19766)
```

Controls: **WASD** move · **left mouse** laser · **1–8** skills · **G** propose alliance · **wheel** zoom · **Esc** back. On death the fog lifts; drag to spectate and press F1 for the full tactical view. Start from the menu's **新手教程** for the 27-lesson guided course.

## Repository map

| Path | Contents |
|---|---|
| `src/` · `include/` | C simulation kernel (`combat.c`, `vision.c`, `skill.c`, `alliance.c`, `bridge_api.c`), CLI and tests |
| `server/` · `frontend/` | Python bridge/server and Three.js r170 3D presentation, HUD, title/stargate, training |
| `scripts/` | Build/utility scripts, QQ-mail notification helper, quota guard, legacy Blender asset tools |
| `defense_ppt/` | Final defense deck + visual assets (public credits anonymized) |
| `archive/` | Historical handover material; internal history archive is local-only |
| `production/` | Local production tree (gameplay/V2–V4 film sources, QA) — large media is not in Git |
| `V37.md` · `V38.md` | V37 controls and V38/V40 visual feature notes |
| `AI_GUIDE.md` | **Start here for AI collaborators** — current state, rules, file map and rebuild commands |
| `AGENTS.md` | AI session entry point + platform policy/notification rules |

## Checks & provenance

```powershell
.\build.bat
.\build\empire_cli.exe
git status --short
git log --oneline --decorate -5
```

The public repository contains code, documentation and small artifacts; the final V4 video, editable opening package, score and deck are published through the **[v4.0-final release](https://github.com/ZhengCunyuan/THE_EMPIRE-Dev/releases/tag/v4.0-final)**. Personal names and student IDs were removed from the public source, credits, deck and end title on 2026-12-21. No private credentials or `.env` files are included.
