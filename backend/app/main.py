"""FastAPI app: HTTP layer only. Chess logic lives in pgn.py / analysis.py / coach/."""

import logging
import os
import uuid
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import schemas
from .analysis import EngineLike, analyse_game, critical_moments
from .coach.explain import build_facts, explain_move
from .coach.llm import LLM, get_llm
from .config import settings
from .engine import Engine
from .pgn import ParsedGame, PGNError, parse_pgn
from .ratelimit import RateLimiter, client_key

log = logging.getLogger("chessmind")


@dataclass
class GameRecord:
    parsed: ParsedGame
    analysis: dict[float, list[schemas.MoveAnalysis]] = field(default_factory=dict)
    explanations: dict[tuple[int, str], schemas.Explanation] = field(default_factory=dict)  # (ply, language)
    # Engine facts per ply, shared by /lines and /explain, so the variations shown on the
    # board are exactly the lines the AI explains.
    facts: dict[int, schemas.EngineFacts] = field(default_factory=dict)


_DEFAULT = object()


def create_app(
    engine: EngineLike | None = None,
    llm: "LLM | None | object" = _DEFAULT,
    language: str | None = None,
    static_dir: str | None = None,
    explain_limit: int | None = None,
    max_games: int | None = None,
) -> FastAPI:
    """Pass `engine`/`llm` in tests; otherwise real Stockfish and the configured LLM are used."""

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        owned = None
        if engine is None and settings.stockfish_path and os.path.exists(settings.stockfish_path):
            owned = Engine(settings.stockfish_path)
            app.state.engine = owned
        elif engine is None:
            log.warning("STOCKFISH_PATH not set or not found; analysis endpoints will return 503.")
        yield
        if owned:
            owned.close()

    app = FastAPI(title="ChessMind AI", version="0.1.0", lifespan=lifespan)
    app.state.engine = engine
    app.state.llm = get_llm() if llm is _DEFAULT else llm
    app.state.language = language or settings.coach_language
    app.state.explain_limiter = RateLimiter(
        settings.explain_limit_per_hour if explain_limit is None else explain_limit
    )
    app.state.games: dict[str, GameRecord] = {}  # in-memory; lost on restart (fine for MVP)
    app.state.max_games = settings.max_games if max_games is None else max_games
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health", response_model=schemas.Health)
    def health(request: Request):
        return schemas.Health(
            status="ok",
            engine=request.app.state.engine is not None,
            llm_configured=request.app.state.llm is not None,
        )

    @app.post("/api/games", response_model=schemas.Game, status_code=201)
    def create_game(body: schemas.GameCreate, request: Request):
        try:
            parsed = parse_pgn(body.pgn)
        except PGNError as e:
            raise HTTPException(status_code=422, detail=str(e))
        game_id = uuid.uuid4().hex[:12]
        games = request.app.state.games
        games[game_id] = GameRecord(parsed=parsed)
        while len(games) > request.app.state.max_games:  # dicts keep insertion order: drop the oldest
            games.pop(next(iter(games)))
        return _game_out(game_id, parsed)

    @app.get("/api/games/{game_id}", response_model=schemas.Game)
    def get_game(game_id: str, request: Request):
        return _game_out(game_id, _get_record(request, game_id).parsed)

    # Sync `def` on purpose: FastAPI runs it in a worker thread, so the
    # several-second engine run doesn't block other requests.
    @app.post("/api/games/{game_id}/analyze", response_model=schemas.GameAnalysis)
    def analyze_game(game_id: str, request: Request, body: schemas.AnalyzeRequest | None = None):
        record = _get_record(request, game_id)
        limit = (body.time_limit if body and body.time_limit else None) or settings.engine_time_limit
        moves = _ensure_analysis(request, record, limit)
        return schemas.GameAnalysis(
            game_id=game_id, time_limit=limit, moves=moves, critical_moments=critical_moments(moves)
        )

    @app.post("/api/lines", response_model=schemas.EngineFacts)
    def lines(body: schemas.LinesRequest, request: Request):
        """Stockfish facts for one move (best lines, reply line, mate squares). No LLM, not
        rate-limited, cached per ply; used to show variations for every selected move."""
        record = _get_record(request, body.game_id)
        _check_ply(record, body.ply)
        return _ensure_facts(request, record, body.ply)

    @app.post("/api/explain", response_model=schemas.Explanation)
    def explain(body: schemas.ExplainRequest, request: Request):
        record = _get_record(request, body.game_id)
        _check_ply(record, body.ply)
        language = body.language or request.app.state.language
        if (body.ply, language) in record.explanations:
            return record.explanations[body.ply, language]  # cached: free, not counted
        if not request.app.state.explain_limiter.allow(client_key(request, settings.trust_proxy)):
            raise HTTPException(
                status_code=429,
                detail="Слишком много объяснений за час. Попробуйте позже или разверните приложение локально.",
            )

        move = record.parsed.moves[body.ply - 1]
        facts = _ensure_facts(request, record, body.ply)
        text, llm_used, error = explain_move(move, facts, request.app.state.llm, language)
        result = schemas.Explanation(
            game_id=body.game_id, ply=body.ply, explanation=text, llm_used=llm_used, error=error, facts=facts
        )
        if llm_used:  # only cache real answers, so a later retry can succeed
            record.explanations[body.ply, language] = result
        return result

    # Serve the built frontend last, so every /api route above wins over it.
    site = static_dir if static_dir is not None else settings.frontend_dist
    if site and (Path(site) / "index.html").is_file():
        app.mount("/", StaticFiles(directory=site, html=True), name="site")
    elif site:
        log.warning("FRONTEND_DIST=%s has no index.html; serving the API only.", site)

    return app


def _get_record(request: Request, game_id: str) -> GameRecord:
    record = request.app.state.games.get(game_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Game not found. Upload it again.")
    return record


def _check_ply(record: GameRecord, ply: int) -> None:
    if ply > len(record.parsed.moves):
        raise HTTPException(status_code=422, detail=f"ply must be 1..{len(record.parsed.moves)}")


def _ensure_facts(request: Request, record: GameRecord, ply: int) -> schemas.EngineFacts:
    if ply not in record.facts:
        analysis = _ensure_analysis(request, record, settings.engine_time_limit)[ply - 1]
        move = record.parsed.moves[ply - 1]
        record.facts[ply] = build_facts(move, analysis, _get_engine(request), settings.engine_deep_time_limit)
    return record.facts[ply]


def _ensure_analysis(request: Request, record: GameRecord, limit: float) -> list[schemas.MoveAnalysis]:
    if limit not in record.analysis:
        record.analysis[limit] = analyse_game(record.parsed, _get_engine(request), limit)
    return record.analysis[limit]


def _get_engine(request: Request) -> EngineLike:
    eng = request.app.state.engine
    if eng is None:
        raise HTTPException(status_code=503, detail="Chess engine not available. Set STOCKFISH_PATH.")
    return eng


def _game_out(game_id: str, g: ParsedGame) -> schemas.Game:
    return schemas.Game(
        game_id=game_id,
        headers=g.headers,
        start_fen=g.start_fen,
        moves=[schemas.Move(**vars(m)) for m in g.moves],
    )


app = create_app()
