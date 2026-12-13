# Voice and board arrows with Codex

## December 13, 2026

Daryn asked Codex to extend narration and the review board on a branch from main.
Codex read the project and API notes, ran Vite on port 5173 and used the existing
FastAPI and Stockfish processes on port 8000. The implementation was split into
four tested commits covering voice preferences, spoken SAN and sentence queues,
the green best-move arrow, and red reply and blue variation arrows.

The browser test used the real engine with Fool's Mate. It checked the red d8–h4
reply after 2. g4, the blue replay arrow, flip coordinates, mobile sizing, and
retention of the controls on reload. Speech mocks checked the delayed voice list,
voice and speed settings, queued phrases, and cancellation. The sound of an
installed voice needs a manual browser check.

The first push used the local name frontend/voice-arrows. The shared repository
already had a frontend branch, so Git rejected the nested name. Codex pushed
the same four commits under frontend-voice-arrows and verified the remote tip.

## December 14, 2026

Daryn requested a walkthrough for the defense and a review from Sayat. Codex
expanded the README, split the two implementation decisions, and found the
existing PR #4 targeting main. The follow-up uses that PR for the documentation
update and review.
