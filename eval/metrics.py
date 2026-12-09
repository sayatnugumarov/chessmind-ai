"""Automatic checks for one coach answer, against Stockfish/python-chess ground truth.

Every check is a simple, explainable rule (no LLM judge), so a grader can see
exactly why an answer passed or failed. Known limits are listed in eval/README.md.
"""

import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

import chess

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.coach.board_facts import mentioned_moves, normalize_san  # noqa: E402

BAD = {"inaccuracy", "mistake", "blunder"}

# Words that call a move bad, in Russian and English (stems, lower case).
# Includes the chess slang "блундер" and the model's garbled "блут", seen in real answers.
_BAD_WORDS = re.compile(
    r"(ошибк|ошибоч|зевок|зевн|неточн|проигрыва|блунд|блут|плох|blunder|mistake|inaccura|loses)", re.I
)
# "мат", "мата", "матом", ... but not "материал"; English "mate"/"checkmate".
_MATE = re.compile(r"\bмат(а|ом|у|е)?\b|\b(check)?mate\b", re.I)


@dataclass
class Truth:
    """What Stockfish and python-chess say about one test position."""

    fen_before: str
    fen_after: str
    played_san: str
    classification: str
    best_san: str | None
    line_sans: list[str] = field(default_factory=list)  # all moves in engine lines (best + reply)
    mate_involved: bool = False  # the played move mates, or the opponent mates right after it


@dataclass
class Check:
    unsupported_moves: list[str]
    verdict_correct: bool
    names_best_move: bool | None  # None when not applicable (good/best moves)
    mentions_mate: bool
    mate_ok: bool  # mentions mate when there is one; for no-mate cases, does not claim one
    words: int

    @property
    def fully_correct(self) -> bool:
        return (
            not self.unsupported_moves
            and self.verdict_correct
            and self.names_best_move is not False
            and self.mate_ok
        )


def _legal_sans(fen: str) -> set[str]:
    b = chess.Board(fen)
    return {normalize_san(b.san(m)) for m in b.legal_moves}


def unsupported_moves(answer: str, t: Truth) -> list[str]:
    """Piece moves, captures and castling in the answer that are not legal in the position
    before or after the played move and do not appear in the engine lines."""
    ok = _legal_sans(t.fen_before) | _legal_sans(t.fen_after)
    ok |= {normalize_san(s) for s in t.line_sans + [t.played_san]}
    return sorted(mentioned_moves(answer) - ok)


def says_bad(answer: str) -> bool:
    return bool(_BAD_WORDS.search(answer))


def names_move(answer: str, san: str) -> bool:
    """True if the move appears as a token (check/mate signs optional)."""
    core = re.escape(normalize_san(san))
    return re.search(rf"(?<![A-Za-z0-9]){core}(?:=[QRBN])?[+#]?(?![a-z0-9])", answer) is not None


def check_answer(answer: str, t: Truth) -> Check:
    bad_move = t.classification in BAD
    mentions_mate = bool(_MATE.search(answer))
    return Check(
        unsupported_moves=unsupported_moves(answer, t),
        verdict_correct=says_bad(answer) == bad_move,
        names_best_move=(names_move(answer, t.best_san) if bad_move and t.best_san else None),
        mentions_mate=mentions_mate,
        mate_ok=mentions_mate if t.mate_involved else not mentions_mate,
        words=len(answer.split()),
    )
