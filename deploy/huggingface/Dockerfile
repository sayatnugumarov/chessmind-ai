# Hugging Face Space build: fetch the project from GitHub, then build it exactly like
# the repository's own Dockerfile. To deploy a newer version: Settings -> Factory rebuild.
FROM alpine/git:2.47.2 AS source
ARG REPO=https://github.com/sayatnugumarov/chessmind-ai.git
ARG REF=main
RUN git clone --depth 1 --branch "$REF" "$REPO" /src

FROM node:22-slim AS frontend
WORKDIR /app
COPY --from=source /src/package.json /src/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY --from=source /src/index.html /src/tsconfig.json /src/vite.config.ts ./
COPY --from=source /src/src ./src
RUN npm run build

FROM python:3.12-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends stockfish \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=source /src/backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY --from=source /src/backend backend
COPY --from=frontend /app/dist dist
ENV STOCKFISH_PATH=/usr/games/stockfish \
    FRONTEND_DIST=/app/dist \
    TRUST_PROXY=true \
    EXPLAIN_LIMIT_PER_HOUR=20 \
    MAX_GAMES=200 \
    COACH_LANGUAGE=ru \
    PORT=7860
RUN useradd -m -u 1000 app
USER app
EXPOSE 7860
CMD ["sh", "-c", "uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port ${PORT}"]
