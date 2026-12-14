from fastapi.testclient import TestClient

from app.coach.llm import LLMError, LLMReply
from app.engine import MATE_CP, Score
from app.main import create_app
from app.pgn import parse_pgn

from .fakes import FakeEngine

PGN = "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#"


class FakeLLM:
    """Returns `answers` in order (the last one repeats)."""

    def __init__(self, answer="Nf6 allowed Qxf7#. Play g6 instead.", fail=False, answers=None):
        self.answers = answers or [answer]
        self.answer, self.fail, self.messages = self.answers[0], fail, []

    def chat(self, messages, tools=None):
        self.messages.append(list(messages))
        if self.fail:
            raise LLMError("LLM rate limit reached.")
        return LLMReply(content=self.answers[min(len(self.messages), len(self.answers)) - 1])


def scripted_engine():
    g = parse_pgn(PGN)
    return FakeEngine(
        scores={g.moves[5].fen_before: Score(30), g.moves[5].fen_after: Score(MATE_CP, mate=1)},
        best={g.moves[5].fen_before: "g7g6", g.moves[5].fen_after: "h5f7"},
    )


def upload(client):
    return client.post("/api/games", json={"pgn": PGN}).json()["game_id"]


def test_explain_uses_llm_and_sends_engine_facts():
    llm = FakeLLM()
    client = TestClient(create_app(engine=scripted_engine(), llm=llm, language="en"))
    r = client.post("/api/explain", json={"game_id": upload(client), "ply": 6})
    assert r.status_code == 200
    body = r.json()
    assert body["llm_used"] is True and body["error"] is None
    assert body["explanation"] == llm.answer
    assert body["facts"]["classification"] == "blunder"
    assert body["facts"]["best_lines"][0]["moves_san"][0] == "g6"
    assert body["facts"]["reply_line"]["moves_san"] == ["Qxf7#"]

    prompt = llm.messages[0][1]["content"]
    assert '"played_move": "Nf6"' in prompt
    assert "White mates in 1" in prompt
    assert "Qxf7#" in prompt


def test_explanation_is_cached():
    llm = FakeLLM()
    client = TestClient(create_app(engine=scripted_engine(), llm=llm, language="en"))
    gid = upload(client)
    client.post("/api/explain", json={"game_id": gid, "ply": 6})
    client.post("/api/explain", json={"game_id": gid, "ply": 6})
    assert len(llm.messages) == 1


def test_llm_failure_falls_back_to_template():
    client = TestClient(create_app(engine=scripted_engine(), llm=FakeLLM(fail=True), language="en"))
    body = client.post("/api/explain", json={"game_id": upload(client), "ply": 6}).json()
    assert body["llm_used"] is False
    assert "rate limit" in body["error"]
    assert "Nf6 is classified as blunder" in body["explanation"]
    assert "g6" in body["explanation"]


def test_no_llm_configured_still_returns_facts():
    client = TestClient(create_app(engine=scripted_engine(), llm=None, language="en"))
    body = client.post("/api/explain", json={"game_id": upload(client), "ply": 6}).json()
    assert body["llm_used"] is False and "LLM_API_KEY" in body["error"]


def test_ply_out_of_range():
    client = TestClient(create_app(engine=scripted_engine(), llm=FakeLLM(), language="en"))
    r = client.post("/api/explain", json={"game_id": upload(client), "ply": 99})
    assert r.status_code == 422


class DeepDisagreesEngine(FakeEngine):
    """Deep search (multipv>1) prefers a different move than the analysis did."""

    def analyse(self, board, time_limit, multipv=1, root_moves=None):
        if multipv > 1:
            self.calls += 1
            import chess
            from app.engine import Line
            alt = chess.Move.from_uci("b8c6") if board.piece_at(chess.B8) else list(board.legal_moves)[0]
            return [Line(score=Score(40), pv=[alt])]
        return super().analyse(board, time_limit, multipv, root_moves)


def test_explanation_leads_with_same_best_move_as_analysis():
    g = parse_pgn(PGN)
    eng = DeepDisagreesEngine(best={g.moves[5].fen_before: "g7g6"})
    client = TestClient(create_app(engine=eng, llm=FakeLLM(), language="en"))
    gid = upload(client)
    table = client.post(f"/api/games/{gid}/analyze").json()["moves"][5]
    facts = client.post("/api/explain", json={"game_id": gid, "ply": 6}).json()["facts"]
    assert table["best_move_san"] == "g6"
    assert facts["best_lines"][0]["moves_san"][0] == "g6"


def test_best_played_mating_move_is_kept_in_explanation():
    g = parse_pgn(PGN)
    eng = FakeEngine(best={g.moves[6].fen_before: "h5f7"})
    client = TestClient(create_app(engine=eng, llm=None, language="en"))
    gid = upload(client)
    table = client.post(f"/api/games/{gid}/analyze").json()["moves"][6]
    body = client.post("/api/explain", json={"game_id": gid, "ply": 7}).json()
    assert table["classification"] == "best"
    assert table["best_move_san"] == "Qxf7#"
    assert body["facts"]["best_lines"][0]["moves_san"][0] == "Qxf7#"
    assert body["facts"]["reply_line"] is None
    assert "best move was Qxf7#" in body["explanation"]


def test_prompt_lists_pieces_and_explains_moves():
    llm = FakeLLM()
    client = TestClient(create_app(engine=scripted_engine(), llm=llm, language="ru"))
    client.post("/api/explain", json={"game_id": upload(client), "ply": 6})
    system, user = llm.messages[0][0]["content"], llm.messages[0][1]["content"]
    assert "Russian" in system
    assert '"queen h5"' in user and '"bishop c4"' in user
    assert "Qxf7# = white queen h5->f7, captures pawn, check, checkmate" in user
    assert '"classification_word_to_use": "грубая ошибка"' in user


def test_invented_move_triggers_one_rewrite():
    llm = FakeLLM(answers=["Better was Nc3 or Bb5.", "Nf6 allowed Qxf7#; g6 was better."])
    client = TestClient(create_app(engine=scripted_engine(), llm=llm, language="en"))
    body = client.post("/api/explain", json={"game_id": upload(client), "ply": 6}).json()
    assert body["llm_used"] is True
    assert body["explanation"] == "Nf6 allowed Qxf7#; g6 was better."
    assert len(llm.messages) == 2
    assert "Bb5, Nc3" in llm.messages[1][-1]["content"]


def test_persistent_invented_moves_fall_back_to_template():
    llm = FakeLLM(answers=["Play Nc3!", "Still Nc3."])
    client = TestClient(create_app(engine=scripted_engine(), llm=llm, language="en"))
    body = client.post("/api/explain", json={"game_id": upload(client), "ply": 6}).json()
    assert body["llm_used"] is False
    assert "Nc3" in body["error"]
    assert "Nf6 is classified as blunder" in body["explanation"]


def test_russian_template():
    client = TestClient(create_app(engine=scripted_engine(), llm=None, language="ru"))
    text = client.post("/api/explain", json={"game_id": upload(client), "ply": 6}).json()["explanation"]
    assert text.startswith("Nf6: грубая ошибка (допускает форсированный мат).")
    assert "у белых мат в 1" in text
    assert "Лучший ход по движку: g6." in text


def test_g4_prompt_explains_why_qh4_is_mate():
    from app.analysis import analyse_game
    from app.coach.explain import allowed_moves, build_facts, facts_for_prompt

    g = parse_pgn("1. f3 e5 2. g4 Qh4#")
    eng = FakeEngine(best={g.moves[2].fen_after: "d8h4"})
    analysis = analyse_game(g, eng, 0.01)
    facts = build_facts(g.moves[2], analysis[2], eng, 0.01)
    prompt = facts_for_prompt(g.moves[2], facts, "ru")
    assert '"checkmate_explained"' in prompt
    assert "f2: attacked by black queen h4" in prompt
    assert "without g4, Qh4# would not be mate: white could answer g3" in prompt
    assert "Kf2" in allowed_moves(facts, ["Kf2"])


def test_baseline_gets_only_position_and_move():
    from app.coach.explain import explain_move_baseline

    g = parse_pgn("1. f3 e5 2. g4 Qh4#")
    llm = FakeLLM(answer="g4 — грубая ошибка.")
    text, error = explain_move_baseline(g.moves[2], llm, "ru")
    assert (text, error) == ("g4 — грубая ошибка.", None)
    system, user = llm.messages[0][0]["content"], llm.messages[0][1]["content"]
    assert "Russian" in system and "engine" not in system.lower()
    assert g.moves[2].fen_before in user and "Move played: g4" in user
    # No engine or board facts leak into the baseline prompt.
    for word in ("Stockfish", "eval", "best", "pieces_before_move", "Qh4", "checkmate_explained"):
        assert word not in user


def test_baseline_reports_llm_errors():
    from app.coach.explain import explain_move_baseline

    g = parse_pgn("1. e4")
    text, error = explain_move_baseline(g.moves[0], FakeLLM(fail=True), "en")
    assert text == "" and "rate limit" in error


def test_explain_response_includes_mate_squares_for_the_board():
    g = parse_pgn("1. f3 e5 2. g4 Qh4#")
    eng = FakeEngine(best={g.moves[2].fen_after: "d8h4"})
    client = TestClient(create_app(engine=eng, llm=None, language="en"))
    gid = client.post("/api/games", json={"pgn": "1. f3 e5 2. g4 Qh4#"}).json()["game_id"]
    mate = client.post("/api/explain", json={"game_id": gid, "ply": 3}).json()["facts"]["mate"]
    assert mate["source"] == "reply_line" and mate["king"] == "e1" and mate["checkers"] == ["h4"]
    assert mate["block_squares"] == ["f2", "g3"] and mate["defences_before"] == ["g3"]
    assert {"square": "f2", "reason": "attacked", "by": ["h4"]} in mate["escapes"]
    # The played mating move itself, and a quiet move without any mate.
    mate4 = client.post("/api/explain", json={"game_id": gid, "ply": 4}).json()["facts"]["mate"]
    assert mate4["source"] == "played_move" and mate4["fen"] == g.moves[3].fen_after
    assert client.post("/api/explain", json={"game_id": gid, "ply": 1}).json()["facts"]["mate"] is None


def test_request_language_overrides_the_default_and_is_cached_separately():
    llm = FakeLLM()
    client = TestClient(create_app(engine=scripted_engine(), llm=llm, language="ru"))
    gid = upload(client)

    def ask(**language):
        return client.post("/api/explain", json={"game_id": gid, "ply": 6, **language})

    assert ask(language="en").status_code == 200
    assert "Russian" not in llm.messages[-1][0]["content"]
    assert "English" in llm.messages[-1][0]["content"]
    assert '"classification_word_to_use": "blunder"' in llm.messages[-1][1]["content"]
    ask()  # omitted: the server default, not the cached English answer
    assert "Russian" in llm.messages[-1][0]["content"]
    ask(language="en")
    ask(language="ru")  # both cached
    assert len(llm.messages) == 2


def test_unknown_language_is_rejected():
    client = TestClient(create_app(engine=scripted_engine(), llm=FakeLLM()))
    r = client.post("/api/explain", json={"game_id": upload(client), "ply": 6, "language": "kk"})
    assert r.status_code == 422

