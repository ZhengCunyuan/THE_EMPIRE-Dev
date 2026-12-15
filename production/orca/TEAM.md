# THE EMPIRE — ORCA Production Team (Phase 1)

Runtime: ORCA 1.4.307, host `local`; execution-session runtime ID
`d8d1a14f-c1c1-4f48-bb04-33080bb7912f` (process-scoped, changes on restart).
Repository registered in ORCA: `THE_EMPIRE_Main` (`b4975350-d90f-4139-abd2-c8db207c32ed`).

| Role | Agent | Model | Output ownership |
|---|---|---|---|
| Executive Producer / Coordinator | DSH (this session) | DeepSeek Harness | `production/coordination/**`, final report |
| Game Lore & Visual Research | Antigravity (Gemini role) | `gemini-4-neon` | `production/research/**` |
| Technical Production Engineer | Antigravity | `gemini-4-neon` | `production/technical/**` |
| Independent QA (L0/L1) | DSH | `deepseek-account/deepseek-v4-pro` | `production/qa/**` |
| Chief Creative Director | Codex workspace (Astra) | `gpt-6.3-astra` | `production/astra/**` |

Rules:

- Original game files and existing assets are read-only.
- No agent may edit another agent's owned files.
- Research agents must cite evidence and must not invent canon.
- Only Astra makes core artistic decisions.
- No paid cloud services, no installs of large software, no credential exposure.
- Gate 1 and Gate 2 require explicit user approval before full-film production.

## Actual availability note (2026-12-15)

ORCA reports a Gemini CLI agent, but the first worker launch failed with
`notSignedIn` and the message that Gemini Code Assist for individuals is no longer
supported; the supported migration path is Antigravity. The research role was
therefore run on Antigravity using Gemini 4 Neon. The Gemini CLI binary and app
being installed does not mean an authenticated, usable worker exists.

ORCA's model metadata advertises a `persistent` effort for Astra, but
`worker-start --effort persistent` was rejected by ORCA as unsupported for this
agent/model. Astra was run with `ultra` instead. Persistent/resume behavior remains
unverified and is not claimed as available.
