# ChessMind AI — Chess Coach

Beginners can see *which* moves were mistakes but not *why*. ChessMind AI analyses an uploaded
PGN game with Stockfish, finds the critical mistakes, and uses an LLM coach to explain them in
plain language, grounded in the engine's actual analysis (the LLM never invents evaluations).
Explanations can be read aloud in the browser.

University final project (2 students). Release: **`v1.0`** on `main`. Status: [PLAN.md](PLAN.md).

## What the application does

1. Accepts a single PGN game.
2. Displays the position after each selected move.
3. Uses Stockfish to evaluate moves and classify mistakes (inaccuracy / mistake / blunder).
4. Shows the engine's best move and the critical moments.
5. Explains a selected move with an LLM coach (in Russian by default), grounded in engine and
   python-chess facts. If the LLM is unavailable, the server returns a factual template.
6. Reads the explanation aloud (browser speech synthesis).

A separate practice board supports legal moves, undo, board rotation and FEN copying. Its local hints
are demonstrations, not engine analysis. The interface is in Russian; documentation is in English.

## Team

| Member | Primary responsibility |
| --- | --- |
| Sayat | Backend: FastAPI, chess logic, Stockfish integration, AI coach, backend tests |
| Daryn | Frontend: React board UI, PGN workflow, voice, integration, evaluation contributions |

Technology: React, TypeScript, Vite, chess.js, FastAPI, python-chess, Stockfish, an OpenAI-compatible
LLM API (Groq by default). Runs locally; no database or public deployment.

## Backend setup (Windows, PowerShell)

Requirements: Python 3.12, Stockfish, a free LLM API key (Groq recommended).

1. **Stockfish** — download the Windows build from https://stockfishchess.org/download/
   (or the GitHub release `stockfish-windows-x86-64-*.zip`), unzip anywhere, e.g. `C:\tools\stockfish\`.
2. **Python environment**
   ```powershell
   cd backend
   python -m venv .venv
   .venv\Scripts\python -m pip install -r requirements.txt
   ```
3. **Configuration** — copy `backend/.env.example` to `backend/.env` and set:
   - `STOCKFISH_PATH` — full path to the Stockfish `.exe`
   - `LLM_API_KEY` — key from https://console.groq.com (free). To use Gemini or OpenAI instead,
     change `LLM_BASE_URL` and `LLM_MODEL` (examples in `.env.example`).
   - `COACH_LANGUAGE` — `ru` (default) or `en`, the language of coach explanations.

   `.env` is git-ignored. **Never commit API keys.**
4. **Run**
   ```powershell
   .venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
   ```
   Open http://localhost:8000/docs to try the endpoints.

Without an LLM key the app still works: explanations fall back to an engine-facts template.

## Tests

```powershell
cd backend
.venv\Scripts\python -m pytest -q
```
Tests use a fake engine and a fake LLM, so they need no API key. Tests in
`tests/test_engine_real.py` run against real Stockfish and are skipped if `STOCKFISH_PATH` is unset.

Engine speed check on your machine: `.venv\Scripts\python scripts\bench_engine.py`.

## Frontend setup

Run `npm.cmd install` and `npm.cmd run dev` from the repository root. Open http://localhost:5173. Vite proxies /api to localhost:8000. See the detailed frontend instructions below.


## Быстрый запуск обеих частей из корня проекта

Первый терминал:

```powershell
.\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000
```

Второй терминал:

```powershell
npm.cmd run dev
```

Откройте http://localhost:5173. Документация API: http://localhost:8000/docs.
В третьем терминале можно проверить настоящую интеграцию:

```powershell
node --experimental-strip-types scripts/check-integration.mjs
```

Эта проверка загружает короткую партию, запускает настоящий Stockfish, получает объяснения и проверяет ошибку неправильного PGN. Если ключ ИИ не настроен, используется шаблонное объяснение.

## Review controls

Use the language selector beside the page title to switch between Russian, Kazakh, and English.
The browser remembers the selection. The coach can explain moves in Russian and English.
The Kazakh interface shows Russian server explanations with a language notice.

Choose a PGN file or paste the game notation, then click **Загрузить PGN**. To try the
interface before starting the server, click **Открыть демо без сервера**. Select a move
and use **До хода** and **После хода** to compare positions. With keyboard focus on
the board, use the arrow keys to move through the game. The first Tab on the page offers
a shortcut to the main content. After analyzing the game, select a move to see its
engine lines and click any move in a line to show that position.

Open **Спросить о ходе голосом или текстом** to type a command in Russian, Kazakh, or
English. Dictation uses the selected language when the browser provides speech
recognition and has microphone access. Review the transcription before submitting.
Try **ход 2 чёрных**, **келесі қате**, or **what if Nc3?**. The last
example checks a legal alternative from before the selected move using the existing
Stockfish-backed review API. **Проверить свою оценку позиции** checks a square for
attacks, defenses, or occupancy using the position before the move.

After analysis, click a move in **Оценка партии** to jump to it. The compact chart sits below
the variations in the analysis column and shows the selected score in its header.
Its bars shrink to fit a long game. When the coach returns
a reply, click its moves in **Варианты** below the explanation. A hypothetical answer has a **Показать вариант на доске**
button. Return to the recorded position with **После хода**. If the backend restarts during
review, **Восстановить партию** resubmits the original PGN and keeps the selected move.

The history can show only White's moves, Black's moves, or the critical moments found by Stockfish.
**Скачать разбор** saves a text report of those moments and the open coach explanation.
Use **Перестать ждать** to leave a pending request and keep the current board.

On the practice board, **Загрузить позицию по FEN** sets the starting position for
play and undo. The promotion menu offers all four legal pieces. Use **Разыграть эту
позицию** to try the board you are viewing in a review, or **Перенести партию в
разбор PGN** to copy practice moves to the review form.

### Review layout and evaluation bar

After opening a game, the upload form collapses to the player names and
**Загрузить другую партию**. On desktop, the board stays in view while the analysis
column scrolls with the page. The board uses the viewport height to leave room for
its controls. The analysis column starts with the verdict, explanation, and
clickable variations. Open the voice coach or position check as needed.

After analysis, the bar shows the displayed position's Stockfish evaluation. Use
**До хода** and **После хода** to compare scores. The bar is beside the board on desktop
and directly below it on phones. Its visible label uses one decimal for pawn scores
and `M1`, `M2`, and so on for mate. Flip changes which end shows White while the score
stays from White's point of view. During a variation preview the rail is empty because
the API does not score each replayed step.

### Voice and board arrows

Click **Озвучить объяснение** to hear the coach sentence by sentence. The coach says
`Qh4#` as «ферзь аш четыре, мат» in Russian. Open **Настройки озвучки** to choose a
voice and set the speed between **0.80× and 1.20×**. The default speed is **0.95×**.
**Авто** picks an available voice for the language, preferring Natural or Online, then
Google, then another matching voice. Voice choices are saved per language in the browser.
Click **Остановить** or change moves to stop the full queue.

**Стрелки** is on by default and remembers your choice in the browser. After analysis,
choose **До хода** to see Stockfish's best move in green. Choose **После хода** and request
an explanation to see the opponent's reply in red. Click a move in a variation to show
a blue arrow for that step. **Перевернуть** rotates the board and the arrows together.
The text below the board identifies the displayed arrow.

To try it, load `1. f3 e5 2. g4 Qh4#`, analyze it, select `2. g4`, and request an
explanation. The red arrow points from `d8` to `h4`.

Run the frontend build and command checks from the repository root:

```powershell
npm.cmd ci
npm.cmd run build
node --experimental-strip-types scripts/test-coach-commands.mjs
node --experimental-strip-types scripts/test-speech.mjs
node --experimental-strip-types scripts/test-evaluation.mjs
```

With the frontend and the Stockfish-backed API running, set the browser executable and run
the browser regression check. Set `FRONTEND_URL` if Vite is listening on a different port.

```powershell
$env:CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node scripts/check-browser.mjs
```

The browser check uses the real engine. It simulates a stale game ID and stubs the browser's
speech APIs to verify the controls and state transitions.

To check that the board is never cut off (laptop, desktop, tablet and phone sizes; needs only Vite,
it uses the offline demo):

```powershell
node scripts/check-board-fit.mjs
```

Phone layout (tap targets, board shown when a move is picked, sideways phone; needs the
backend with Stockfish):

```powershell
node scripts/check-mobile.mjs
```

## Try it on a phone

With the backend running (see above), start the website so other devices on your network can open it, and
use the `Network:` address it prints on the phone (same Wi-Fi, or the laptop on the phone's hotspot):

```powershell
npm.cmd run dev -- --host
```

`npm.cmd` avoids PowerShell's script-execution block on `npm`. Allow Node.js in the Windows firewall
prompt only on a network you trust, and stop it (`Ctrl+C`) afterwards: anyone on the network can use the
app while it runs. Dictation needs HTTPS, so on the phone only typed commands and reading aloud work.

## Online version (optional, not used by the team)

The course only requires the local setup above. We did not deploy: as of December 2026 a Docker
Space on Hugging Face needs a paid plan (PRO), and Render's free plan has only 0.1 CPU, too slow for
Stockfish. The files are kept in case you want a public link. The same app runs as **one Docker container**,
FastAPI then serves the API *and* the built website, with Stockfish installed inside (`Dockerfile`).

**Hugging Face Spaces (needs a PRO subscription for Docker Spaces; written before that change):**
1. Create an account at huggingface.co → **New Space** → SDK **Docker** → *Blank*.
2. Upload the two files from [`deploy/huggingface/`](deploy/huggingface/) (`README.md`, `Dockerfile`).
   They build the `main` branch of this repository from GitHub.
3. Space → **Settings → Variables and secrets** → *New secret*: `LLM_API_KEY` = your Groq key.
   Never put the key in a file.
4. Wait for the build (a few minutes); the site opens at `https://<user>-<space>.hf.space`.
5. After new commits on `main`: **Settings → Factory rebuild**.

Public defaults (change them as Space variables): `EXPLAIN_LIMIT_PER_HOUR=20` new AI explanations per
visitor per hour (cached ones are free), `MAX_GAMES=200` games kept in memory, `TRUST_PROXY=true`.
A Space on the free hardware sleeps after a period without visitors; the first visit then takes about a minute.

**Any machine with Docker:**
```powershell
docker build -t chessmind .
docker run -p 7860:7860 -e LLM_API_KEY=your_key chessmind
```
Then open http://localhost:7860. Without Docker, the same one-server mode works locally: run
`npm run build`, set `FRONTEND_DIST=../dist` in `backend/.env`, start the backend and open http://localhost:8000.

## Documentation

| Document | Contents |
| --- | --- |
| [PLAN.md](PLAN.md) | Status at v1.0 and what is not done |
| [DECISIONS.md](DECISIONS.md) | Technical choices and trade-offs |
| [backend/API.md](backend/API.md) | API contract maintained with the backend |
| [CLAUDE.md](CLAUDE.md) | Instructions for coding agents (also used as AGENTS.md) |
| [agent-logs/](agent-logs/) | Key agent sessions |
| [SETUP.md](SETUP.md) | Windows installation and troubleshooting (Nov 15 snapshot) |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Components and data flow (Nov 15 snapshot) |
| [API.md](API.md) | API overview written by the frontend team (Nov 15 snapshot) |
| [TESTING.md](TESTING.md) | Automated checks and verification limits (Nov 15 snapshot) |
| [DEMO.md](DEMO.md) | Repeatable demonstration walkthrough |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Team ownership and branch workflow |
| [REFLECTION.md](REFLECTION.md) | Checkpoint reflection (final team reflection still to be written) |

## Branches

| Branch | Purpose |
| --- | --- |
| `main` | Release (`v1.0`) |
| `integration` | Combined application used for testing; merged into `main` for the release |
| `backend` / `frontend` | Each member's development history |
