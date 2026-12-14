from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.main import create_app
from app.ratelimit import RateLimiter, client_key

from .fakes import FakeEngine


def test_sliding_window():
    now = [0.0]
    rl = RateLimiter(2, window=60, clock=lambda: now[0])
    assert rl.allow("a") and rl.allow("a") and not rl.allow("a")
    assert rl.allow("b")  # per visitor
    now[0] = 61
    assert rl.allow("a")  # window passed


def test_zero_means_no_limit():
    rl = RateLimiter(0)
    assert all(rl.allow("a") for _ in range(100))


def test_client_key_uses_proxy_header_only_when_trusted():
    req = SimpleNamespace(headers={"x-forwarded-for": "1.2.3.4, 10.0.0.1"}, client=SimpleNamespace(host="10.0.0.1"))
    assert client_key(req, trust_proxy=True) == "1.2.3.4"
    assert client_key(req, trust_proxy=False) == "10.0.0.1"


def test_explain_returns_429_after_limit_but_cache_is_free():
    client = TestClient(create_app(engine=FakeEngine(), llm=None, explain_limit=1))
    gid = client.post("/api/games", json={"pgn": "1. e4 e5 2. Nf3"}).json()["game_id"]
    assert client.post("/api/explain", json={"game_id": gid, "ply": 1}).status_code == 200
    r = client.post("/api/explain", json={"game_id": gid, "ply": 2})
    assert r.status_code == 429 and "Попробуйте позже" in r.json()["detail"]


def test_cached_explanations_do_not_count():
    from app.coach.llm import LLMReply

    class OkLLM:
        def chat(self, messages, tools=None):
            return LLMReply(content="Хороший ход.")

    client = TestClient(create_app(engine=FakeEngine(), llm=OkLLM(), explain_limit=1))
    gid = client.post("/api/games", json={"pgn": "1. e4"}).json()["game_id"]
    for _ in range(3):  # first call is counted, the repeats come from the cache
        assert client.post("/api/explain", json={"game_id": gid, "ply": 1}).status_code == 200
