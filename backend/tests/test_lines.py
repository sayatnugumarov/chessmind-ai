from fastapi.testclient import TestClient

from app.coach.llm import LLMReply
from app.engine import MATE_CP, Score
from app.main import create_app
from app.pgn import parse_pgn

from .fakes import FakeEngine

PGN = "1. f3 e5 2. g4 Qh4#"


class CountingLLM:
    def __init__(self):
        self.calls = 0

    def chat(self, messages, tools=None):
        self.calls += 1
        return LLMReply(content="g4 — грубая ошибка, после Qh4# мат.")


def setup(explain_limit=None):
    g = parse_pgn(PGN)
    engine = FakeEngine(
        scores={g.moves[2].fen_after: Score(-MATE_CP, mate=-1)},
        best={g.moves[2].fen_before: "b1c3", g.moves[2].fen_after: "d8h4"},
    )
    llm = CountingLLM()
    client = TestClient(create_app(engine=engine, llm=llm, language="ru", explain_limit=explain_limit))
    gid = client.post("/api/games", json={"pgn": PGN}).json()["game_id"]
    return client, gid, engine, llm


def test_lines_returns_engine_facts_without_calling_the_llm():
    client, gid, _, llm = setup()
    r = client.post("/api/lines", json={"game_id": gid, "ply": 3})
    assert r.status_code == 200
    facts = r.json()
    assert facts["played_san"] == "g4" and facts["classification"] == "blunder"
    assert facts["best_lines"][0]["moves_san"][0] == "Nc3"
    assert facts["reply_line"]["moves_san"] == ["Qh4#"]
    assert facts["mate"]["king"] == "e1"
    assert llm.calls == 0


def test_lines_are_cached_and_reused_by_explain():
    client, gid, engine, llm = setup()
    first = client.post("/api/lines", json={"game_id": gid, "ply": 3}).json()
    calls_after_lines = engine.calls
    assert client.post("/api/lines", json={"game_id": gid, "ply": 3}).json() == first
    explanation = client.post("/api/explain", json={"game_id": gid, "ply": 3}).json()
    assert engine.calls == calls_after_lines  # no new engine work for the repeat or for explain
    assert explanation["facts"] == first  # the AI explains exactly the lines shown on the board
    assert llm.calls == 1


def test_lines_are_not_rate_limited():
    client, gid, _, _ = setup(explain_limit=1)
    for ply in (1, 2, 3, 4):
        assert client.post("/api/lines", json={"game_id": gid, "ply": ply}).status_code == 200


def test_lines_errors():
    client, gid, _, _ = setup()
    assert client.post("/api/lines", json={"game_id": gid, "ply": 9}).status_code == 422
    assert client.post("/api/lines", json={"game_id": gid, "ply": 0}).status_code == 422
    assert client.post("/api/lines", json={"game_id": "nope", "ply": 1}).status_code == 404
