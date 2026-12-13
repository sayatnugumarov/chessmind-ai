# ChessMind AI as one container: FastAPI backend + Stockfish + the built React site.
# Build:  docker build -t chessmind .
# Run:    docker run -p 7860:7860 -e LLM_API_KEY=... chessmind   ->  http://localhost:7860
# The LLM key is passed at run time (or as a hosting "secret"), never built into the image.

# --- Stage 1: build the frontend (React + Vite) ---
FROM node:22-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src
RUN npm run build

# --- Stage 2: Python backend with Stockfish, serving the built site ---
FROM python:3.12-slim
# Debian's stockfish package installs the engine at /usr/games/stockfish.
RUN apt-get update \
    && apt-get install -y --no-install-recommends stockfish \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
COPY --from=frontend /app/dist dist

# Public-deployment defaults; all can be overridden by the host's environment settings.
ENV STOCKFISH_PATH=/usr/games/stockfish \
    FRONTEND_DIST=/app/dist \
    TRUST_PROXY=true \
    EXPLAIN_LIMIT_PER_HOUR=20 \
    MAX_GAMES=200 \
    COACH_LANGUAGE=ru \
    PORT=7860

# Run as a normal user (Hugging Face Spaces expects uid 1000).
RUN useradd -m -u 1000 app
USER app
EXPOSE 7860
CMD ["sh", "-c", "uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${PORT}"]
