# DECISIONS

Short records of important choices: what, why, and alternatives considered.

## D1 — Small monolithic FastAPI backend, in-memory storage (2026-11-15)
Single FastAPI app; uploaded games and analyses stored in a Python dict. No database, auth or job queue.
**Why:** 3 weeks to code freeze, local-only demo; nothing needs to survive a restart.
**Trade-off:** restarting the server forgets games (frontend re-uploads on 404).

## D2 — REST/JSON contract defined by Pydantic schemas (2026-11-15)
`backend/app/schemas.py` + `backend/API.md` + auto-generated `/docs`. Client holds chat history for `/ask`.
**Why:** lets the frontend work independently; stateless questions are simpler than server sessions.
**Rejected:** WebSockets/streaming (not needed for MVP).

## D3 — LLM provider: Groq via the OpenAI-compatible API, isolated in `llm.py` (2026-11-15)
Default `openai/gpt-oss-120b` on Groq; Gemini (AI Studio) as backup by changing `.env` only.
**Why:** free tier with ~1,000 requests/day covers development and repeated evaluation runs; supports
tool calling; very fast. Gemini Flash's free quota was reported as low as ~20 requests/day; OpenRouter
free models are limited to 50/day and their tool support varies by model.
**Consequence:** answer quality relies on grounding the model in engine facts, not on model strength.

## D4 — Engine time limit 0.1 s per position for full-game analysis (2026-11-15)
Benchmark (`scripts/bench_engine.py`, i3-1215U, 2 threads, 88 positions):

| time/position | total | best-move agreement vs 0.5 s |
|---|---|---|
| 0.05 s | 4.6 s | 81% |
| 0.1 s | 8.9 s | 86% |
| 0.2 s | 17.8 s | 82% |
| 0.5 s | 44.2 s | 100% (reference) |

Agreement plateaus (differences are mostly between near-equal moves), so 0.1 s gives acceptable
quality at ~6–9 s per game. Single-position requests (`/explain`, `/ask`) use 0.5 s with MultiPV 3.
Each position is analysed once: the eval after move k is the eval before move k+1.

## D5 — Move classification (2026-11-15)
`cp_loss` = drop in the mover's evaluation, with evaluations clamped to ±1000 cp first
(so "+15 → +11" is not a blunder). Thresholds: inaccuracy ≥ 50, mistake ≥ 100, blunder ≥ 200.
Playing the engine's best move is always `best`. **Allowing a forced mate is always a blunder**, even when
already losing (found during testing: 7.Be2 allowing mate-in-1 was only a "mistake" due to clamping).

## D6 — Explanations stay consistent with the analysis table (2026-11-15)
The deeper `/explain` search sometimes preferred a different (near-equal) move than the 0.1 s analysis,
so the user saw "best: Bxf7+" in the list but "engine preferred O-O" in the explanation. Now the move
shown by `/analyze` is always the first line in the explanation facts (searched with `root_moves` if needed).

## D7 — Graceful LLM failure (2026-11-15)
If the LLM is unconfigured, rate-limited or fails, `/explain` returns a template built from engine
facts with `llm_used: false` and an `error` message. Failed answers are not cached, so retries work.
**Why:** a free-tier rate limit must not break the live demo.

## D8 — Preserve best played moves in explanations (2026-11-15)
Real HTTP integration with Fool's Mate exposed that filtering the played move out
of alternatives also removed it when it was the engine's best move. Keep it in
that case, so `/explain` agrees with `/analyze`, including on a mating move.
The frontend also handles nullable `reply_line` and best-move fields from schemas.py.

## D9 — Grounded, Russian coach explanations (2026-11-15)
First real run with Groq showed the explanation in English while the UI is Russian, plus geometry
errors (e.g. "g4 opens the a8–h1 diagonal", "the f-pawn is still on f2" after 1.f3).
Changes:
- `COACH_LANGUAGE` (default `ru`): prompt instructions stay in English, the answer is in Russian;
  moves keep standard English SAN (as on the board). The fallback template is translated too.
- The prompt no longer relies on the model reading FEN: python-chess lists every piece's square and
  spells out each engine move ("Qh4# = black queen d8->h4, check, checkmate"). The model is told to
  leave out geometry it cannot derive from these facts, and gets the exact word for the classification.
- Answers are checked for piece moves/captures/castling that are not in the engine facts. One rewrite
  is requested; if moves are still invented, the fact-only template is returned (`llm_used: false`).
  Quiet pawn moves ("e3") are not checked because they are indistinguishable from square names.
**Result:** on 4 test moves all answers were Russian with correct squares; no rewrite was needed.
Remaining weakness: occasional awkward wording and unverifiable strategic claims → measured in the
AI evaluation, not solved by rules.

## D10 — Explain *why* a checkmate works (2026-12-07)
Browser check of PR #1: for 2.g4 the coach said "Black mates with Qh4#" but not why. D9's rule
("leave out geometry you cannot derive") made the model too cautious, because the facts did not
contain the mechanism of the mate.
Fix (`app/coach/mate_facts.py`, computed with python-chess):
- For any checkmate in the played move, the engine continuation or the best line: mated king,
  checking piece, every neighbouring square with the reason it is unavailable (own piece / attacked,
  computed with the king lifted off so squares behind it on the line count), block squares, capture.
- When the opponent mates immediately: replay the position before the played move with a null move
  and the same mating move. If that is not mate, the defences that existed then (2.g4: "White could
  answer g3") are exactly what the played move gave up. If it is mate anyway, the threat already existed.
- These defence moves are added to the allowed-moves check so the coach may name them.
**Result (real LLM):** "...d1 is taken by your queen, f1 by your bishop, d2 and e2 by your pawns, f2 is
attacked by the queen; the check cannot be blocked on f2 or g3 and the queen cannot be taken. Before
g4 you had the defence g3..." The explanation is now correct and teaches the actual lesson.


## D11 — Branch strategy: personal branches, `integration`, then `main` (from Daryn's docs, 2026-11-15)
Each member develops on their own branch (`backend`, `frontend`, PRs from forks); the combined
application is assembled and tested on `integration`. `main` first held only English documentation;
for the release, `integration` was merged into `main` and tagged `v1.0` (2026-12-07).
**Why:** each member can demonstrate their own history while the team always has one runnable branch.

## D12 — Practice-board hints are labelled as demos (from Daryn's docs, 2026-11-15)
The free practice board keeps local educational hints (`src/analysis.ts`) that do not call the server.
The UI labels them as demonstrations so they are not mistaken for Stockfish analysis. The same applies
to the offline review demo added in PR #1 (`src/demo.ts`): it is opened by a separate
"demo without server" button and labelled «ДЕМОНСТРАЦИОННЫЙ РАЗБОР».

## Frontend follow-up after v1.0

Use browser speech recognition as input for a defined set of review commands, with the
transcript editable before submission. The command handler can answer board facts using
chess.js. For a hypothetical move, it sends a one-move PGN with the original position as
its starting FEN and requests an explanation from the existing API. This keeps chess
legality testable and avoids requiring a new backend endpoint for that workflow.

## Practice and review handoff

Reuse FEN when copying a displayed position to practice so the board starts from the
position the player sees, including variations. Return practice play as PGN so it follows
the same import and analysis flow as a file. Keep the current game visible when cancelling
a request. Cancellation stops the browser from waiting for the response.

## D13 — Browser voices and spoken chess notation (2026-12-13)

Use the browser's speech synthesis with per-language voice preferences and a shared speed.
Read the voice list immediately and again on `voiceschanged` because it can arrive after
the component mounts. Convert chess notation at the speech boundary so the interface and
API retain SAN. Queue each sentence separately and cancel the whole queue when the active
move changes or the listener presses Stop.

The existing browser assertion expected a single utterance. Codex updated it to check
both sentences of the sample explanation and cancellation on a move change. The test
uses simulated voices and cannot judge how the installed voices sound.

## D14 — Contextual arrows in board coordinates (2026-12-13)

Draw the arrow in SVG grid units so it scales with the board. Use the analyzed UCI move
before the played move, parse the opponent's SAN reply with chess.js after the played move,
and reuse the coordinates from replay when previewing a variation. Flip both axes so the
overlay matches the board's rotated square order. Keep a text description for screen readers.

The first arrow commit covered the best move only. The next step added regression checks for
the red `d8 → h4` reply, the blue variation arrow, flip coordinates, mobile sizing, and
the saved toggle. During publication, Codex initially used `frontend/voice-arrows` on the
shared remote. Git rejected the name because `frontend` already exists there, so the remote
branch became `frontend-voice-arrows`.

## D15 — Evaluate explanations: grounded coach vs. the same LLM without facts (2026-12-10)
The AI feature is evaluated on `/explain`, which already works end to end, instead of waiting for `/api/ask`.
Baseline = the same model, persona, language and length rules, given only the FEN and the move
(`explain_move_baseline`). Ground truth = Stockfish labels at 0.3 s/position, computed at run time.
Answers are graded by simple rules (`eval/metrics.py`), not by an LLM judge, so every pass/fail can be
explained; a blind A/B sheet adds human 1–5 scores. 14 positions × 2 repeats.
**Why:** the claim of the project is that grounding makes explanations correct; comparing against the
same model without grounding isolates exactly that. **Result:** 93% vs 14% fully correct
(eval/README.md). **Trade-off:** a small, opening-heavy set; rule-based checks have known errors,
listed in eval/README.md.

## D16 — Evaluation grading bugs found by reading answers by hand (2026-12-10)
The first run's numbers were not trusted until flagged answers were read:
- The verdict check missed the baseline's garbled "блут" (blunder): unfair to the baseline → stems added.
- A forced mate in 2 (Legal trap) did not count as a mate case, so the coach's correct "this allows mate"
  was graded as a false claim → any forced mate Stockfish finds now counts.
- Regrading re-ran Stockfish, whose lines differ slightly between searches, so moves the coach had been
  shown looked "invented" → the engine lines are stored with each answer and reused when regrading.
The agent wrote all three bugs; the first two were found by reading flagged answers, the third because
a number changed in an implausible way after a fix. The final numbers come from a fresh run after the fixes.

## D17 — Online version: one Docker container on Hugging Face Spaces (2026-12-13)
FastAPI also serves the built frontend (`FRONTEND_DIST`), so one container and one URL run everything;
Stockfish comes from Debian's package. Hosting: Hugging Face Spaces (Docker, then free, 2 vCPU; **since changed, see D27**) because
Stockfish needs CPU; Render's free tier has 0.1 CPU. The Space builds `main` from GitHub, so the
repository README is not changed by Space requirements.
**Public-site safeguards:** per-visitor hourly limit on new AI explanations (protects the shared free
Groq key, especially during the defense), a cap on games in memory, `X-Forwarded-For` trusted only when
configured. The key is a Space secret; `.dockerignore` keeps `backend/.env` out of the image.
**Not verified locally:** Docker is not installed on the development laptop, so the image was first
built on the host; the one-server mode itself was tested locally (`FRONTEND_DIST`, real Stockfish and LLM).
**Trade-offs:** a free Space sleeps when unused (about a minute to wake); limits and games are in memory
and reset on restart. Deployment is optional for the course; the local README stays the main setup.

## D18 — Sticky review board with a viewport-height budget (2026-12-14)

Keep the board and its controls sticky on wide, sufficiently tall screens. Cap the
column with `100dvh - 15rem` to leave space for the slim game header and board controls.
After a successful load, fold the import form. Place the verdict, explanation,
variations, and critical moments in that order, with voice and position tools closed.
Render the variation buttons into the analysis column with a React portal so they
still share the board's existing replay state. The phone layout puts the bar below the
board and uses one page scroll.

Review found that the first layout kept the import form expanded and hid variations
inside the sticky column's own scrollbar. At 1366 × 768, the revised browser check
requires the whole board, explanation, and variations card to fit at `scrollY = 0`.

## D19 — White-relative evaluation bar (2026-12-14)

Map centipawns to White's share with `50 + 50 × tanh(cp / 400)`. The center stays sensitive
to small swings and large leads taper near the ends, while the text keeps the exact score.
Mate fills the winning side, using the centipawn sign for an already-mated position. Flip
the visual alignment only. Show the compact score on the rail and keep the exact value
in the meter's accessible text. Reserve space for the empty rail so the board stays
in place when analysis arrives.

## D20 — Pieces are sized from the board, not from the screen (2026-12-14)
After D18 the board's size depends on the viewport *height* (it must fit without scrolling), but pieces
were still sized from the viewport *width* (`vw`, and a fixed 62 px above 1500 px). On laptops with
125–150% display scaling (e.g. 1536×730 CSS px) the board got 460 px while its squares needed 496 px,
so the h-file and rank 1 were cut off; zooming the browser to 90% hid the problem, which is how it was
noticed. Fix: the board is a CSS size container, pieces are 78% of a square in container units, and grid
tracks are `minmax(0, 1fr)` so content can never push the board wider than its box.
`scripts/check-board-fit.mjs` checks 12 screen sizes and fails on the old CSS.

## D21 — The evaluation chart shows the whole game inside its card (2026-12-14)
With a real 44-move game (88 half-moves) the chart's 38 px bars made the page ~4,400 px wide and pushed the
board off screen; the 4-move demo game never showed it. The chart card is now limited to the right panel and
the bars shrink to fit (min 3 px), so the whole game is one overview on laptops (≥1280 px); smaller screens
scroll inside the card, never the page. Kept rather than removed: it is the only whole-game overview (where
the advantage swung), which matters for real games. `scripts/check-board-fit.mjs` covers long games.

## D22 — Variations for every move, without the AI (2026-12-14)
Variations used to arrive only with the AI explanation, so a player saw "what was better" only after
asking the LLM. `POST /api/lines` returns the Stockfish facts for one move (best lines, reply, mate squares)
with no LLM call and no rate limit; the frontend loads it whenever a move is selected. Facts are cached
per ply and `/explain` reuses them, so the board's variations and the AI's text describe the same lines.
While a line is previewed, the evaluation bar shows that line's score instead of going empty.
**Trade-off:** each newly selected move costs ~1 s of Stockfish time on the server (cached afterwards).

## D23 — Russian, Kazakh, and English interface (2026-12-15)

The page title includes a native language selector. React context updates both
workspaces without reloading the page, and local storage restores the selection.
Keep stable variation IDs so changing the displayed label preserves the open line.
Local hints, demo text and report labels use the selected language. Live
explanations use the server's configured language and command recognition uses
Russian.

## D24 — Phone layout (2026-12-15)

Phones keep the same one-column page; `src/mobile.css` only enlarges tap targets
to 44 px, hides the arrow-key hint on touch screens and limits the board to the
screen height when the phone is held sideways. Moves are listed below the board,
so picking one scrolls the board back into view. A separate phone interface was
not worth a second layout to maintain. `scripts/check-mobile.mjs` guards this.

## D25 — Coach explanations in English (2026-12-15)

`/api/explain` takes an optional `language` (`ru` or `en`) and caches per move and
language; the interface sends its own language and hides an explanation written in
the other one. Kazakh was left out: there is no checked template or model quality
test for it, and many browsers have no Kazakh voice, so the Kazakh interface gets
Russian explanations. The AI evaluation was run on Russian answers only; its numbers
do not describe English quality. (Voice commands followed in D26.)

## D26 — Multilingual review commands and keyboard entry (2026-12-15)

Recognize the supported Russian, Kazakh, and English commands in the browser.
All three use the same legal-move and position checks. Read out the displayed
language, and cancel dictation if the interface language changes. In the Kazakh
interface, mark Russian server explanations so speech tools read them in Russian.
Add a keyboard shortcut past the sidebar and use piece names in accessible labels.
An early parser treated the Kazakh phrase for “best move” as a numbered move.
The command tests caught this, so the numbered form now requires a real number.

## D27 — What we decided not to do (2026-12-15)

- **Online deployment (D17):** Docker Spaces on Hugging Face now need a paid plan, and Render's free plan
  gives 0.1 CPU, too slow for Stockfish. The defense runs locally, which the course allows; the deploy files
  stay in the repository. A phone can use the laptop's app over the same Wi-Fi (README).
- **Human blind rating of the evaluation:** not run. The reported results are the automatic checks only
  (`eval/RESULTS.md`); nobody rated clarity or usefulness, so we make no claim about them. The sheet and the
  key remain in `eval/results/` for anyone who wants to run it.
- **`/api/ask` (tool-using coach):** not built; the scope stayed with explaining moves from engine facts.
- **Kazakh coach explanations:** not built (D25); the Kazakh interface shows Russian explanations.

## Where the agent was wrong, and how we noticed (Claude Code)

| # | What the agent did wrong | How it was noticed | Fix |
|---|---|---|---|
| 1 | Wrote a real-engine test with Black's queen next to White's king (the queen could simply be taken), expecting Black to be winning | The test failed with eval 0.00; reading the position showed the test, not the code, was wrong | Moved the queen (Nov 15) |
| 2 | `/analyze` and `/explain` could name different "best moves" (shallow vs. deep search) | First end-to-end run with real Stockfish showed Bxf7+ in the table and O-O in the explanation | Explanation always leads with the table's move (D6) |
| 3 | Clamping evaluations hid that a move allowed mate in one when already losing ("mistake", not "blunder") | Same end-to-end run, 7.Be2 | "Allows forced mate ⇒ blunder" rule (D5) |
| 4 | Removed the played move from the explanation even when it was the best move (incl. a mating move) | Daryn's real HTTP integration test with fool's mate | Daryn's fix + regression test (D8) |
| 5 | English coach answers and wrong geometry ("g4 opens the a8–h1 diagonal", "f-pawn on f2" after 1.f3) | First run with a real LLM key, read in the browser | Russian output, computed board facts, invented-move check (D9) |
| 6 | Claimed the coach had *invented* Nc3; Nc3 was in fact in the engine's top lines | Checking the actual facts sent to the LLM | Corrected the claim to the user; no code change |
| 7 | Its own "don't describe geometry" rule made the coach say *that* 2…Qh4# mates but not *why* | Browser review of PR #1 against the stated check | Computed mate facts and the null-move test (D10) |
| 8 | Wrote a confusing leftover expression in the evaluation runner | Re-reading its own code before running it | Rewritten before the first run |
| 9 | Three evaluation grading bugs (missed slang "блут", mate-in-2 not counted, regrade used new engine lines) | Reading flagged answers by hand; an implausible number change after a fix | Fixed, fresh full run (D16) |
| 10 | Kept working on `integration` instead of the planned `backend` branch without pointing out the drift | The team asked why `backend` was unused | Short task branches + pull requests for the remaining work |
| 11 | Added `Co-Authored-By: Claude` lines to commits, which made "Claude" a GitHub contributor | Seen on GitHub's contributors page | History rewritten with backups; attribution turned off in settings |
| 12 | Sized the chess pieces from the screen width while the board was sized from the screen height, so on laptops with 125–150% display scaling the h-file and rank 1 were cut off; the 4-move demo and a 100% desktop window never showed it | Sayat's screenshot: wrong at 100% browser zoom, fine at 90% | Pieces sized from the board itself; `check-board-fit.mjs` checks 12 sizes and fails on the old CSS (D20) |
| 13 | Gave the evaluation chart fixed 38 px bars, so a real 88-half-move game made the page about 4,400 px wide; only the 4-move demo had been tried | Sayat's screenshot of a 50-move game widening the page | Bars shrink to fit the card; the long-game check fails on the old CSS (D21) |
| 14 | In the variations PR the evaluation bar kept "mate in 1" on the final Qh4# position and on a hypothetical "what if" move (the agent's own browser check even expected that), and Explain reset an open variation preview | Daryn's agent, testing the PR in a browser (agent-logs, Dec 14) | Fixed in the same PR; the browser check now asserts all three cases (D22) |
| 15 | Chose Hugging Face Spaces as free hosting (D17) from memory; Docker Spaces now need a paid plan | A web search on Dec 15, when the team asked about testing on a phone | Deployment dropped (optional for the course); the local setup stays the main one |

Pattern: unit tests with fakes passed in almost every case; the errors were found by **running the real
thing** (engine, LLM, browser) and **reading the output**, not by more tests of the same kind.
