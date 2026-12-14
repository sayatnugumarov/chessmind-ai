---
title: ChessMind AI
emoji: ♟️
colorFrom: green
colorTo: gray
sdk: docker
app_port: 7860
pinned: false
---

# ChessMind AI — chess coach

Upload a PGN game: Stockfish finds the mistakes and an AI coach explains them in Russian,
grounded in the engine's analysis. Source code, setup and evaluation:
https://github.com/sayatnugumarov/chessmind-ai

This Space builds the `main` branch of that repository (see `Dockerfile`).
Set `LLM_API_KEY` under Settings → Variables and secrets (as a **secret**).
