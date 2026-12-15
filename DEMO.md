# Demonstration guide

Use the current `main` checkout and start both servers using [README.md](README.md).
The demonstration works without an LLM key by using factual template explanations.

## Preparation

1. Open `http://localhost:8000/api/health` and confirm `engine: true`.
2. Open `http://localhost:5173/`.
3. Keep both server terminals open.
4. State whether the demonstration uses a real LLM or the fallback. Do not describe a template as an AI-generated answer.

## Walkthrough

### 1. Load a short game

Select the PGN review tab (`Разбор PGN`), click `Вставить пример` (insert example), and then `Загрузить PGN` (upload PGN).

The example is Fool's Mate:

```pgn
[White "Student"]
[Black "Friend"]
[Result "0-1"]

1. f3 e5 2. g4 Qh4# 0-1
```

Expected result: four half-moves in the history and the starting board position.

### 2. Navigate the game

Select `f3`, `e5`, `g4`, and `Qh4#`. Show that the board displays the position after each move. Use the initial-position button and board rotation.

### 3. Analyze

Click `Анализировать партию` (analyze game), wait for completion, and select a move. Show classifications, White-POV evaluation, the engine's best move, and critical moments.

Exact numerical scores can vary with engine version and search time. Focus on the supported workflow, not a pre-written score.

### 4. Explain

Select `2. g4`. Open `Qh4#` from the engine reply line to show the mating position on the board.
Then click `После хода` and `Объяснить выбранный ход` (explain selected move). If `llm_used`
is false, explain that the server is presenting a template from engine facts.

Select `2... Qh4#` and request its explanation. The played mating move must remain the best move, and the absence of a continuation must not crash the interface.

### 5. Show language and voice controls

Switch to English beside the page title and request the explanation again. Play it aloud,
then type `back` or `move 2 black` in the voice coach. Switch to Kazakh and try
`2-жүріс қаралар`. Only use live dictation when the browser supports the selected language.

### 6. Show error handling

Enter `1. Ke3` and upload. The backend should reject the illegal PGN with HTTP 422 and the frontend should display an error. Reload the valid example afterward.

## What to say about the project

- Stockfish evaluates; the coach explains supplied evidence.
- Restarting the server clears uploaded games, so re-upload is expected.
- The independent practice board's hints are demonstrations.
- The coach handles the commands shown in the review panel.
- [The evaluation results](eval/RESULTS.md) compare Russian explanations with and without Stockfish evidence.

For the defense, rehearse the live walkthrough in about five minutes and record a
two- to three-minute backup from the version agreed with the instructor.
