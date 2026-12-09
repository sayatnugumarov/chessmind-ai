"""Run the AI evaluation: grounded coach vs. baseline LLM on eval/dataset.json.

Usage (from the repo root, with Stockfish and LLM_API_KEY set in backend/.env):
    backend/.venv/Scripts/python eval/run_eval.py
    backend/.venv/Scripts/python eval/run_eval.py --limit 3 --repeats 2

For every case: Stockfish labels the move (ground truth), then the same LLM explains it
  * grounded: our coach (engine + board facts, move check, mate facts) via explain_move
  * baseline: only the position (FEN) and the move via explain_move_baseline
Both answers are graded by eval/metrics.py. Outputs in eval/results/:
  run-<time>.json   every answer and check
  blind_review.csv  answers in random A/B order for human 1-5 scoring (key in blind_key.json)
and the summary eval/RESULTS.md.
"""

import argparse
import csv
import json
import random
import sys
import time
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "backend"))
sys.path.insert(0, str(HERE))

from app.analysis import analyse_game  # noqa: E402
from app.coach.explain import build_facts, explain_move, explain_move_baseline  # noqa: E402
from app.coach.llm import get_llm  # noqa: E402
from app.config import settings  # noqa: E402
from app.engine import Engine  # noqa: E402
from app.pgn import parse_pgn  # noqa: E402
from metrics import BAD, Truth, check_answer  # noqa: E402

RESULTS = HERE / "results"
MODES = ("grounded", "baseline")


def with_retry(call, delay: float, attempts: int = 4):
    """Run an LLM call; on a rate limit wait and retry. `call` returns (text, ok, error)."""
    for i in range(attempts):
        text, ok, error = call()
        if not error or "rate limit" not in error.lower():
            return text, ok, error
        wait = 30 * (i + 1)
        print(f"    rate limit, waiting {wait}s ...", flush=True)
        time.sleep(wait)
    return text, ok, error


def truth_for(move, analysis, facts) -> Truth:
    line_sans = [s for line in facts.best_lines for s in line.moves_san]
    reply = facts.reply_line.moves_san if facts.reply_line else []
    # A mate is involved if the move mates, or Stockfish sees a forced mate after it
    # (in any number of moves, e.g. the Legal trap: 6.Bxf7+ Ke7 7.Nd5#).
    mate = move.san.endswith("#") or facts.eval_after.mate is not None
    return Truth(
        fen_before=move.fen_before,
        fen_after=move.fen_after,
        played_san=move.san,
        classification=analysis.classification,
        best_san=analysis.best_move_san,
        line_sans=line_sans + reply,
        mate_involved=mate,
    )


def run(args) -> dict:
    if not settings.stockfish_path:
        sys.exit("Set STOCKFISH_PATH in backend/.env")
    llm = get_llm()
    if llm is None:
        sys.exit("Set LLM_API_KEY in backend/.env")
    cases = json.loads((HERE / "dataset.json").read_text(encoding="utf-8"))["cases"][: args.limit]
    engine = Engine(settings.stockfish_path)
    rows = []
    try:
        for case in cases:
            game = parse_pgn(case["pgn"])
            move = game.moves[case["ply"] - 1]
            analysis = analyse_game(game, engine, args.engine_time)[case["ply"] - 1]
            facts = build_facts(move, analysis, engine, settings.engine_deep_time_limit)
            truth = truth_for(move, analysis, facts)
            print(f"{case['id']}: {move.san} = {analysis.classification}, best {analysis.best_move_san}", flush=True)
            for rep in range(args.repeats):
                for mode in MODES:
                    t0 = time.perf_counter()
                    if mode == "grounded":
                        text, ok, error = with_retry(
                            lambda: explain_move(move, facts, llm, settings.coach_language), args.delay
                        )
                    else:
                        text, ok, error = _baseline(move, llm, args.delay)
                    seconds = time.perf_counter() - t0
                    check = check_answer(text, truth)
                    rows.append({
                        "case": case["id"], "theme": case["theme"], "repeat": rep, "mode": mode,
                        "played": move.san, "classification": analysis.classification,
                        "best": analysis.best_move_san, "mate_involved": truth.mate_involved,
                        "answer": text, "llm_used": ok, "error": error, "seconds": round(seconds, 1),
                        "unsupported_moves": check.unsupported_moves,
                        "verdict_correct": check.verdict_correct,
                        "names_best_move": check.names_best_move,
                        "mentions_mate": check.mentions_mate, "mate_ok": check.mate_ok,
                        "fully_correct": check.fully_correct, "words": check.words,
                        "fen_before": move.fen_before,
                        # The engine lines the coach was shown, so a regrade uses the same ones.
                        "line_sans": truth.line_sans,
                    })
                    mark = "OK " if check.fully_correct else "-- "
                    print(f"  {mode:8} {mark} {seconds:4.1f}s {check.unsupported_moves or ''}", flush=True)
                    time.sleep(args.delay)
    finally:
        engine.close()
    return {
        "time": datetime.now().isoformat(timespec="seconds"),
        "model": settings.llm_model, "language": settings.coach_language,
        "engine_time": args.engine_time, "repeats": args.repeats, "rows": rows,
    }


def _baseline(move, llm, delay):
    def call():
        text, error = explain_move_baseline(move, llm, settings.coach_language)
        return text, error is None, error
    return with_retry(call, delay)


def pct(n: int, d: int) -> str:
    return f"{100 * n / d:.0f}% ({n}/{d})" if d else "–"


def summarize(run_data: dict) -> str:
    rows = [r for r in run_data["rows"] if r["answer"]]
    lines = [
        "# AI evaluation results",
        "",
        f"Run: {run_data['time']} · model `{run_data['model']}` · answers in `{run_data['language']}` · "
        f"Stockfish {run_data['engine_time']} s/position for labels · {run_data['repeats']} repeat(s).",
        "Method and limits: [README.md](README.md). Raw answers: `results/`.",
        "",
        "| Check | Grounded coach | Baseline (LLM only) |",
        "|---|---|---|",
    ]
    by = {m: [r for r in rows if r["mode"] == m] for m in MODES}

    def metric(name, fn, applies=lambda r: True):
        cells = []
        for m in MODES:
            rs = [r for r in by[m] if applies(r)]
            cells.append(pct(sum(1 for r in rs if fn(r)), len(rs)))
        lines.append(f"| {name} | {cells[0]} | {cells[1]} |")

    metric("**Fully correct** (all checks below pass)", lambda r: r["fully_correct"])
    metric("No invented or illegal moves", lambda r: not r["unsupported_moves"])
    metric("Correct verdict (bad move called bad, good move not)", lambda r: r["verdict_correct"])
    metric("Names Stockfish's best move (bad moves only)", lambda r: r["names_best_move"],
           lambda r: r["classification"] in BAD)
    metric("Mentions the mate (cases with a mate)", lambda r: r["mate_ok"], lambda r: r["mate_involved"])
    metric("No false mate claim (cases without a mate)", lambda r: r["mate_ok"], lambda r: not r["mate_involved"])
    avg ={m: (sum(r["seconds"] for r in by[m]) / len(by[m]) if by[m] else 0) for m in MODES}
    words = {m: (sum(r["words"] for r in by[m]) / len(by[m]) if by[m] else 0) for m in MODES}
    lines.append(f"| Average answer length (words) | {words['grounded']:.0f} | {words['baseline']:.0f} |")
    lines.append(f"| Average time per answer (s) | {avg['grounded']:.1f} | {avg['baseline']:.1f} |")
    fallbacks = sum(1 for r in by["grounded"] if not r["llm_used"])
    if fallbacks:
        lines.append(f"\nGrounded answers that fell back to the fact template: {fallbacks}.")
    failed = [r for r in run_data["rows"] if not r["answer"]]
    if failed:
        lines.append(f"\nCalls without an answer (excluded above): {len(failed)} — {failed[0]['error']}")

    lines += ["", "## Per case", "", "| Case | Move | Stockfish | Best | Grounded | Baseline |", "|---|---|---|---|---|---|"]
    seen = []
    for r in run_data["rows"]:
        if r["case"] in seen:
            continue
        seen.append(r["case"])
        cell = {}
        for m in MODES:
            rs = [x for x in rows if x["case"] == r["case"] and x["mode"] == m]
            ok = sum(1 for x in rs if x["fully_correct"])
            probs = sorted({p for x in rs for p in _problems(x)})
            cell[m] = f"{ok}/{len(rs)} correct" + (f" — {', '.join(probs)}" if probs else "")
        lines.append(
            f"| {r['case']} | {r['played']} | {r['classification']} | {r['best']} | {cell['grounded']} | {cell['baseline']} |"
        )
    return "\n".join(lines) + "\n"


def _problems(r) -> list[str]:
    out = []
    if r["unsupported_moves"]:
        out.append("invented " + "/".join(r["unsupported_moves"]))
    if not r["verdict_correct"]:
        out.append("wrong verdict")
    if r["names_best_move"] is False:
        out.append("no best move")
    if not r["mate_ok"]:
        out.append("mate wrong")
    return out


def write_blind_sheet(run_data: dict, seed: int = 7) -> None:
    rng = random.Random(seed)
    key = {}
    with open(RESULTS / "blind_review.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["item", "case", "position_fen", "move_played", "answer_A", "answer_B",
                    "A_correct_1to5", "A_clear_1to5", "A_helpful_1to5",
                    "B_correct_1to5", "B_clear_1to5", "B_helpful_1to5", "notes"])
        groups = {}
        for r in run_data["rows"]:
            groups.setdefault((r["case"], r["repeat"]), {})[r["mode"]] = r
        for i, ((case, rep), g) in enumerate(groups.items(), start=1):
            if set(g) != set(MODES):
                continue
            order = list(MODES)
            rng.shuffle(order)
            key[f"item{i}"] = {"A": order[0], "B": order[1]}
            w.writerow([f"item{i}", case, g[order[0]]["fen_before"], g[order[0]]["played"],
                        g[order[0]]["answer"], g[order[1]]["answer"]] + [""] * 7)
    (RESULTS / "blind_key.json").write_text(json.dumps(key, indent=2), encoding="utf-8")


def regrade(path: Path, engine_time: float) -> dict:
    """Re-check saved answers with the current rules and fresh Stockfish labels; no LLM calls."""
    data = json.loads(path.read_text(encoding="utf-8"))
    cases = {c["id"]: c for c in json.loads((HERE / "dataset.json").read_text(encoding="utf-8"))["cases"]}
    engine = Engine(settings.stockfish_path)
    truths = {}
    try:
        for cid in {r["case"] for r in data["rows"]}:
            game = parse_pgn(cases[cid]["pgn"])
            move = game.moves[cases[cid]["ply"] - 1]
            analysis = analyse_game(game, engine, engine_time)[cases[cid]["ply"] - 1]
            facts = build_facts(move, analysis, engine, settings.engine_deep_time_limit)
            truths[cid] = truth_for(move, analysis, facts)
    finally:
        engine.close()
    for r in data["rows"]:
        t = truths[r["case"]]
        if "line_sans" in r:
            # Engine lines vary slightly between searches: grade against the lines
            # the coach was actually shown when it answered.
            t = Truth(**{**vars(t), "line_sans": r["line_sans"]})
        c = check_answer(r["answer"], t)
        r.update({
            "classification": t.classification, "best": t.best_san, "mate_involved": t.mate_involved,
            "unsupported_moves": c.unsupported_moves, "verdict_correct": c.verdict_correct,
            "names_best_move": c.names_best_move, "mentions_mate": c.mentions_mate,
            "mate_ok": c.mate_ok, "fully_correct": c.fully_correct, "words": c.words,
        })
    data["regraded"] = datetime.now().isoformat(timespec="seconds")
    return data


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--regrade", type=Path, help="re-check a saved results/run-*.json without calling the LLM")
    p.add_argument("--limit", type=int, default=None, help="only the first N cases")
    p.add_argument("--repeats", type=int, default=1, help="ask each mode N times per case")
    p.add_argument("--engine-time", type=float, default=0.3, help="Stockfish seconds per position for labels")
    p.add_argument("--delay", type=float, default=4.0, help="seconds between LLM calls (free-tier limits)")
    args = p.parse_args()

    RESULTS.mkdir(exist_ok=True)
    data = regrade(args.regrade, args.engine_time) if args.regrade else run(args)
    stamp = data["time"].replace(":", "-")
    (RESULTS / f"run-{stamp}.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    write_blind_sheet(data)
    (HERE / "RESULTS.md").write_text(summarize(data), encoding="utf-8")
    print(f"\nWrote eval/RESULTS.md and eval/results/run-{stamp}.json")


if __name__ == "__main__":
    main()
