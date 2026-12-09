# AI evaluation

**Question:** does grounding the LLM in Stockfish and python-chess facts make the coach's
explanations more correct than asking the same LLM directly?

This is testing, not training: no model is changed. The same LLM answers the same positions twice.

| Mode | What the LLM gets | Code |
|---|---|---|
| **Grounded** (our coach) | Engine evaluation and best lines, piece positions, move descriptions, mate facts; answer checked for invented moves (one rewrite, then template) | `explain_move` in `backend/app/coach/explain.py` |
| **Baseline** | Only the position (FEN) and the move played; same persona, language and length rules | `explain_move_baseline` |

Ground truth comes from **Stockfish** (0.3 s per position): the move's classification and the best move.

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

## Human scoring (blind)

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
