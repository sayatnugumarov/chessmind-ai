# PLAN — ChessMind AI

Status: **2026-12-07, release `v1.0`** (`integration` merged into `main`).
Checkpoint was Nov 16, 2026; planned code freeze was Dec 6, 2026; defense Dec 7–19.

Principle: a working end-to-end MVP beats unfinished advanced features.

## Architecture

```
React (Vite, :5173)  ──JSON/REST──▶  FastAPI (:8000)
                                       ├─ pgn.py        python-chess: parse PGN, FENs per move
                                       ├─ engine.py     one long-lived Stockfish process
                                       ├─ analysis.py   eval every position, cp loss, classification
                                       └─ coach/
                                            ├─ explain.py     engine facts -> LLM explanation (+ fallback)
                                            ├─ board_facts.py piece lists, move descriptions, move check
                                            ├─ mate_facts.py  why a mate works / what the move gave up
                                            ├─ prompts.py
                                            └─ llm.py         only module that talks to the LLM provider
```
Games are kept in memory (no database). Contract: [backend/API.md](backend/API.md).
More detail: [ARCHITECTURE.md](ARCHITECTURE.md) (Nov 15 snapshot).

## Status at v1.0

### Done
- [x] PGN upload and parsing — `POST /api/games`
- [x] Stockfish review of every move, classification, critical moments — `POST /api/games/{id}/analyze`
      (benchmarked: 0.1 s/position, ~9 s for a 44-move game)
- [x] Coach explanation of a move grounded in engine facts, with template fallback — `POST /api/explain`
- [x] Verified with a real LLM (Groq, `openai/gpt-oss-120b`); answers in Russian (`COACH_LANGUAGE`)
- [x] Anti-hallucination: exact board facts, check for invented moves with one rewrite, mate explanations
- [x] React frontend: board, move navigation, PGN upload, review panel, explanation panel, practice board
- [x] Voice: explanations read aloud with the browser Web Speech API, stops on move change (PR #1)
- [x] Offline demo of the review screen (PR #1)
- [x] Backend tests: 60 passing (fake engine + fake LLM, plus real-Stockfish smoke tests); frontend build passes
- [x] README, PLAN, CLAUDE.md, DECISIONS (D1–D12), API docs, 3 agent logs

### Not done in v1.0
- [ ] `/api/ask`: questions about a position with a tool-using coach
- [x] Baseline mode and the grounded-vs-baseline comparison (on `/explain`, D15) — done Dec 10
- [x] AI evaluation: 14-position dataset, `eval/run_eval.py`, results in `eval/` — done Dec 10
- [ ] Final REFLECTION.md in the team's own words (current file is Daryn's Nov 15 checkpoint reflection)
- [x] Voice input (speech-to-text) with review commands — Daryn, Dec 8
- [x] Browser checks for the review flow, narrow layouts, and keyboard navigation
- [ ] Backup demo video

## Original milestones (for reference)

| Period | Planned | Outcome |
|---|---|---|
| Nov 16 | Working end-to-end checkpoint | Done (backend + frontend integrated) |
| Nov 17–23 | `/api/ask`, tools, baseline mode | Not done |
| Nov 24–30 | Evaluation dataset and script | Not done |
| Dec 1–6 | Final docs, rehearsal, `v1.0` | Docs partly done; `v1.0` tagged Dec 7 |

Scope boundaries: no database, authentication, deployment, queues or streaming.

## Frontend follow-up after v1.0

- [x] PGN file picker and drop area
- [x] Before/after board, keyboard navigation, and replay of engine lines
- [x] Voice dictation and typed commands for supported review questions
- [x] Alternative legal move analysis through the existing upload and explain endpoints
- [x] Board-based checks for a player's concrete position assumptions
- [x] FEN setup, full practice promotion, and handoff between practice and review
- [x] Review history filters, downloadable reports, and cancellation of pending requests
- [x] Browser smoke coverage for those workflows against the real engine
- [x] Saved voice and speed settings, sentence playback, and spoken chess notation
- [x] Best-move, reply, and variation arrows with board rotation and a saved toggle
- [x] Sticky desktop review board, compact mobile layout, and a position evaluation bar
- [x] Russian, Kazakh, and English interface with a saved language preference
- [x] Localized coach commands, language-aware dictation, and accessible keyboard entry
