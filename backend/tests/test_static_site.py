from fastapi.testclient import TestClient

from app.main import create_app

from .fakes import FakeEngine


def test_serves_frontend_and_api_from_one_server(tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html><title>ChessMind</title>", encoding="utf-8")
    (tmp_path / "assets").mkdir()
    (tmp_path / "assets" / "app.js").write_text("console.log(1)", encoding="utf-8")
    client = TestClient(create_app(engine=FakeEngine(), llm=None, static_dir=str(tmp_path)))

    page = client.get("/")
    assert page.status_code == 200 and "ChessMind" in page.text
    assert client.get("/assets/app.js").status_code == 200
    # API routes still win over the website.
    assert client.get("/api/health").json()["status"] == "ok"
    assert client.post("/api/games", json={"pgn": "1. e4"}).status_code == 201


def test_without_built_site_only_the_api_is_served(tmp_path):
    client = TestClient(create_app(engine=FakeEngine(), llm=None, static_dir=str(tmp_path)))
    assert client.get("/").status_code == 404
    assert client.get("/api/health").status_code == 200
