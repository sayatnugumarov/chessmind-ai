# Review and frontend polish — 2026-12-14

Developer: Daryn. Tool: OpenAI Codex (desktop).

Daryn asked me to review Sayat's board-fit, engine-variations and agent-log PRs
in that order, explain the findings for his own GitHub review, and prepare two
frontend fixes from the latest main for Sayat to review.

## What I did

- Tested the exact heads of #8 and #9 with FastAPI, Vite, real Stockfish and
  Chrome on the laptop at 100% zoom (1536×864). I used Fool's Mate and the
  Kasparov–Topalov example from #8. The long PGN has 87 recorded half-moves
  and 88 chart positions including the start. #8 showed the whole board for
  both games, had no horizontal page overflow and passed all 12 sizes in its
  board-fit check.
- In #9, variations loaded on both games without an `/api/explain` request.
  A browser probe found that clicking Explain resets an open variation when
  the same facts arrive in a new object. The meter also kept “Чёрные: мат в 1”
  on the final `Qh4#` board and on a hypothetical `Nc3` board, where the same
  coach screen reported −0.60.
- Read #7's agent-log index, summaries and added transcripts. The index flags
  the missing tool in Daryn's November 15 integration summary. The initial
  integration commit confirms the work but does not identify the tool.
- Added tests for the repeated spoken mate, a separate sentence, and a
  different word starting with “мат”. In Russian narration, the formatter now
  leaves the following explicit mate phrase to supply the word. Increased
  the SVG arrowhead from 0.52 to 0.66 board units for all arrow colours.
  At a 390 px viewport, Chrome showed the queen's reply on a 342 px board
  and confirmed that the arrow followed the board when flipped.

## What I got wrong and how I caught it

I initially treated the entire requested script list as available on both PRs.
Looking at the checked-out scripts showed that `check-board-fit.mjs` belongs
to #8 and is absent on #9 and the starting main. I ran a scratch copy on #9.
It reported 60 px clipped at 1280×600. At 1536×864, a separate browser check
measured 5 px of board clipping and 3040 px of long-game page overflow on #9.
#9 can be retested against #8's fixes after the branches are brought together.
A local trial merge reported a conflict in `DECISIONS.md`.
