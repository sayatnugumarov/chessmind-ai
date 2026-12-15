# AI evaluation

**Question:** does grounding the LLM in Stockfish and python-chess facts make the coach's
explanations more correct than asking the same LLM directly?

This is testing, not training: no model is changed. The same LLM answers the same positions twice.

| Mode | What the LLM gets | Code |
|---|---|---|
| **Grounded** (our coach) | Engine evaluation and best lines, piece positions, move descriptions, mate facts; answer checked for invented moves (one rewrite, then template) | `explain_move` in `backend/app/coach/explain.py` |
| **Baseline** | Only the position (FEN) and the move played; same persona, language and length rules | `explain_move_baseline` |

Ground truth comes from **Stockfish** (0.3 s per position): the move's classification and the best move.

## Results (run 2026-12-10, `openai/gpt-oss-120b`, 14 positions × 2 repeats)

Full table: [RESULTS.md](RESULTS.md). Raw answers: `results/run-2026-12-10T00-43-10.json`.

| | Grounded coach | Baseline |
|---|---|---|
| Fully correct | **93%** (26/28) | 14% (4/28) |
| No invented or illegal moves | **100%** | 43% |
| Correct verdict | **100%** | 50% |
| Names Stockfish's best move | 90% | 30% |
| Mentions the mate when there is one | **100%** (8/8) | 12% (1/8) |

**What it means.** Without engine facts the same model often sounds convincing but is wrong: it called
5.Nxf7?? in the Blackburne trap "a good move, a double attack" (it loses), called the good move 5...a6
in the Najdorf "a mistake", and missed 7 of 8 mates. Grounded answers never named an illegal move,
got every verdict right and explained every mate. The two grounded misses recommended a reasonable
move other than Stockfish's first choice (Nf6/d6 instead of Nc6; O-O instead of c3).
The price: grounded answers are longer (97 vs 78 words) and slower (9.8 s vs 2.9 s, mostly the
deeper engine search and occasional rewrite).

**Checked by hand, not only by script.** Every baseline move flagged as invented was verified with
python-chess to be illegal before and after the played move. Two grading bugs were found and fixed
before the final run (see DECISIONS.md): slang "блут" not counted as "blunder", and mate-in-2 not
counted as a mate case. Remaining known errors of the checks, in both directions:
- A false positive against the baseline: it mentioned "Kxf7" only to say it is impossible.
- A miss in the baseline's favour: "White can play Nxe4" (e4 is White's own pawn) passed, because the
  legality check does not check which side may play the move.

The difference between the modes is much larger than these errors.

## Run it

From the repository root, with `STOCKFISH_PATH` and `LLM_API_KEY` set in `backend/.env`:

```powershell
backend\.venv\Scripts\python eval\run_eval.py --repeats 2
```

Options: `--limit N` (first N cases), `--repeats N` (answers per mode per case; the LLM is not
deterministic), `--delay S` (pause between calls for free-tier limits). The run writes:

- `RESULTS.md` — summary table and per-case results
- `results/run-<time>.json` — every answer with its checks
- `results/blind_review.csv` + `results/blind_key.json` — sheet for human scoring

Tests for the checks: `backend\.venv\Scripts\python -m pytest eval -q --rootdir eval`.

## Automatic checks (`metrics.py`)

Each answer is graded with simple rules, no LLM judge, so every pass/fail can be explained:

1. **No invented or illegal moves** — every piece move, capture or castling in the answer must be legal
   in the position before or after the played move, or appear in the engine lines.
2. **Correct verdict** — a bad move (inaccuracy, mistake, blunder) is called bad; a good move is not.
3. **Names the best move** — for bad moves, the answer names Stockfish's best move.
4. **Mate handled correctly** — mentions mate when the move delivers or allows mate in one; does not
   claim mate when there is none.

**Fully correct** = all four pass.

### Known limits (say these in the defense)

- Quiet pawn moves ("e3") are not checked for legality: they look identical to square names.
- Verdict detection uses word stems (Russian/English). A sentence like "это не ошибка" would count as "bad".
  Stems were extended after a real answer used the garbled slang "блут".
- "Names the best move" accepts only Stockfish's first choice; an equally good second-best move counts as a miss.
- Any mention of mate in a no-mate position counts as a false claim, even inside a general tip.
- 14 positions, mostly well-known opening traps; the LLM has probably seen many of them, which helps the baseline.
- Stockfish at 0.3 s is strong but not perfect for close positions (none of the cases are close).

## Human scoring (blind) — not run

**Status (Dec 15): the team decided not to run this** (DECISIONS D27). `RESULTS.md` has automatic checks
only; no clarity or usefulness ratings exist. The steps below are for anyone who wants to run it.

Open `results/blind_review.csv` (Excel works). For each item, answers A and B are the two modes in
random order; **don't look at `blind_key.json` until you are done.** Score each answer 1–5:

- **correct** — chess content is true (check on a board if unsure)
- **clear** — a beginner would understand it
- **helpful** — it teaches something useful for next time

Both team members score independently; then decode with `blind_key.json` and add the averages to `RESULTS.md`.

## Adding cases (dataset format)

`dataset.json` → `cases`, one object per test position:

```json
{"id": "short_unique_name", "pgn": "1. e4 e5 2. Qh5", "ply": 3, "theme": "early queen move"}
```

`ply` = which half-move to explain (1 = White's first move, 2 = Black's first, ...). No labels are needed:
Stockfish computes them. Good sources: your own games from chess.com/lichess (export PGN), especially
moves the site marked as mistakes, plus a few good moves so the coach is not rewarded for calling everything bad.
