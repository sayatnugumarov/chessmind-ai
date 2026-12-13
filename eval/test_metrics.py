"""Tests for the evaluation checks. Run from the repo root:
backend/.venv/Scripts/python -m pytest eval -q
"""

import chess

from metrics import Truth, check_answer, names_move, says_bad, unsupported_moves

# Position before 2.g4 in the fool's mate, and after it.
BEFORE = "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2"
AFTER = "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2"
G4 = Truth(
    fen_before=BEFORE, fen_after=AFTER, played_san="g4", classification="blunder",
    best_san="Nc3", line_sans=["Nc3", "Nf6", "Qh4#"], mate_involved=True,
)
GOOD = Truth(
    fen_before=chess.Board().fen(), fen_after=chess.Board("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1").fen(),
    played_san="e4", classification="best", best_san="e4", line_sans=["e4", "e5"],
)


def test_perfect_answer_passes():
    c = check_answer("g4 — грубая ошибка: чёрные ставят мат ходом Qh4#. Лучше было Nc3.", G4)
    assert c.unsupported_moves == [] and c.verdict_correct and c.names_best_move and c.mate_ok
    assert c.fully_correct


def test_invented_move_is_flagged():
    # Bb5 is not legal for White here (the bishop on f1 is blocked by e2) and not in any line.
    assert unsupported_moves("Лучше было Bb5 или Nc3.", G4) == ["Bb5"]
    assert not check_answer("Ошибка. Лучше было Bb5. Мат Qh4#.", G4).fully_correct


def test_legal_but_unmentioned_moves_are_fine():
    # Nf3 is legal before g4 (just not in the engine lines): allowed, not "invented".
    assert unsupported_moves("Можно было Nh3 или Na3.", G4) == []


def test_verdict_words():
    assert says_bad("Это грубая ошибка") and says_bad("this move is a blunder")
    assert not says_bad("Отличный ход, развивающий фигуру")
    # Slang and a garbled spelling seen in a real baseline answer must count too.
    assert says_bad("Ход g4 – блут") and says_bad("это блундер") and says_bad("плохой ход")
    assert check_answer("e4 — отличный ход, он занимает центр.", GOOD).verdict_correct
    assert not check_answer("e4 — ошибка.", GOOD).verdict_correct


def test_best_move_detection_handles_signs_and_squares():
    assert names_move("лучше было Qh4#", "Qh4#")
    assert names_move("лучше было Nc3!", "Nc3")
    assert not names_move("лучше было Nc3", "Nf3")
    # Best move only required for bad moves.
    assert check_answer("e4 — отличный ход.", GOOD).names_best_move is None


def test_mate_words():
    assert check_answer("Ошибка, после Qh4# мат. Лучше Nc3.", G4).mate_ok
    assert not check_answer("Ошибка, теряет материал. Лучше Nc3.", G4).mate_ok  # "материал" is not mate
    assert not check_answer("e4 хороший ход, но не допускайте мата.", GOOD).mate_ok  # claims mate without one
