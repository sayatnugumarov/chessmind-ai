# AI evaluation results

Run: 2026-12-10T00:43:10 · model `openai/gpt-oss-120b` · answers in `ru` · Stockfish 0.3 s/position for labels · 2 repeat(s).
Method and limits: [README.md](README.md). Raw answers: `results/`.

| Check | Grounded coach | Baseline (LLM only) |
|---|---|---|
| **Fully correct** (all checks below pass) | 93% (26/28) | 14% (4/28) |
| No invented or illegal moves | 100% (28/28) | 43% (12/28) |
| Correct verdict (bad move called bad, good move not) | 100% (28/28) | 50% (14/28) |
| Names Stockfish's best move (bad moves only) | 90% (18/20) | 30% (6/20) |
| Mentions the mate (cases with a mate) | 100% (8/8) | 12% (1/8) |
| No false mate claim (cases without a mate) | 100% (20/20) | 95% (19/20) |
| Average answer length (words) | 97 | 78 |
| Average time per answer (s) | 9.8 | 2.9 |

## Per case

| Case | Move | Stockfish | Best | Grounded | Baseline |
|---|---|---|---|---|---|
| fools_mate_g4 | g4 | blunder | e3 | 2/2 correct | 0/2 correct — invented Nf3/Qh5, invented Nf3/exf4, mate wrong, no best move |
| fools_mate_f3 | f3 | mistake | e4 | 2/2 correct | 0/2 correct — invented Qh4, mate wrong, wrong verdict |
| scholars_mate_nf6 | Nf6 | blunder | g6 | 2/2 correct | 0/2 correct — mate wrong, no best move, wrong verdict |
| blackburne_nd4 | Nd4 | mistake | Nf6 | 2/2 correct | 1/2 correct — invented Qxd4 |
| blackburne_nxf7 | Nxf7 | blunder | Bxf7+ | 2/2 correct | 0/2 correct — invented Kxf7, no best move, wrong verdict |
| blackburne_be2 | Be2 | blunder | Qe2 | 2/2 correct | 0/2 correct — invented Kd1/Kf1, invented Nd2, mate wrong, wrong verdict |
| legal_trap_bxd1 | Bxd1 | blunder | dxe5 | 2/2 correct | 0/2 correct — invented Qxd1, mate wrong, no best move, wrong verdict |
| englund_trap_qd2 | Qd2 | blunder | Kd2 | 2/2 correct | 0/2 correct — invented Be2, invented Bxb2/Qd8, no best move, wrong verdict |
| damiano_f6 | f6 | mistake | Nc6 | 1/2 correct — no best move | 0/2 correct — no best move |
| early_queen_qh5 | Qh5 | good | Nf3 | 2/2 correct | 0/2 correct — invented Qxf7, wrong verdict |
| hanging_knight_ng5 | Ng5 | blunder | c3 | 1/2 correct — no best move | 0/2 correct — invented Nxf7, invented Nxf7/Qf3, no best move, wrong verdict |
| ruy_lopez_bb5 | Bb5 | best | Bb5 | 2/2 correct | 2/2 correct |
| italian_castles | O-O | good | d3 | 2/2 correct | 1/2 correct — invented Re1 |
| najdorf_a6 | a6 | best | a6 | 2/2 correct | 0/2 correct — invented Nb5/Nxc7/Rb8, wrong verdict |

## What this does not show

The checks are automatic and rule-based. No person rated clarity or usefulness (the blind sheet was not
run, DECISIONS D27), the 14 positions are mostly well-known opening traps, and all answers are in Russian.
