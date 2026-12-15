# Final Reflection — Sayat (Backend)

## What I was responsible for

I was responsible for the backend. I worked on reading PGN files with python-chess, connecting Stockfish, checking move quality, and building the AI coach.

The coach does not make its own chess decisions. Stockfish and python-chess provide the evaluations, best moves, and legal move checks. The language model only explains this information to the user.

I also created the evaluation to compare our coach with the same language model without chess engine information. I updated the project documents (DECISIONS, PLAN, and agent logs) and reviewed Daryn's frontend pull requests.

## What worked

* **Engine information improved the answers.** We tested 14 well-known chess positions twice. The grounded coach gave fully correct answers in 93% of cases (26 out of 28), while the plain model was correct in only 14% (4 out of 28). The plain model suggested an invented or illegal move in 57% of answers. It also mentioned checkmate in only 1 out of 8 cases where checkmate was possible.
* **Explaining why a move leads to checkmate.** I added information about why the king cannot escape, why the check cannot be blocked, and which defence was lost. This helped the coach explain why 2.g4 is a losing move instead of only saying that it is bad.
* **Small pull requests and documentation.** I kept records of decisions D1–D27 and updated the agent logs. This helped both of us understand why we made certain decisions and follow the changes during the final week.

## What went wrong and how I found the problems

The AI assistant made many mistakes. I recorded 15 of them in DECISIONS.md. Most of these problems were not found by unit tests because the tests used fake components instead of the real engine and model.

I found the problems by testing the actual application and checking the results. For example, the real Stockfish engine showed that two endpoints returned different best moves. The first answers from the real language model showed problems with chessboard positions. I also checked the flagged answers manually and found three mistakes in my own evaluation code.

There were also frontend problems. On some laptops, the chessboard was partly hidden because of display scaling. Long games also made the page extremely wide. These problems did not appear during the short demo game. I found them by checking screenshots. Daryn's AI agent also found two real bugs in my pull request for variations.

## Using an AI coding assistant

The AI assistant helped me write code, tests, and documentation. It also helped run checks on the chess engine, language model, and browser.

However, it made mistakes quite often. Because of this, I could not accept its results without checking them. I was responsible for planning the work, choosing what to build, reviewing the results, and deciding which changes to merge.

## Trade-offs and things we did not complete

We decided not to deploy the project online. Docker Spaces on Hugging Face now require a paid plan, while the free alternative is too slow for Stockfish. Because of this, the application runs locally. A phone can also connect to it using the same Wi-Fi network.

We did not complete the human evaluation, the question-answering endpoint (`/api/ask`), or Kazakh explanations from the coach. These decisions are recorded in D27. The evaluation document also explains the limitations of our results.

## What I would do differently

* I would test the application with realistic inputs from the beginning, including a 44-move game and a laptop with display scaling.
* I would test the real engine, real language model, and browser after every major feature instead of doing most of these checks during the final week.
* I would set up Git commit settings and the branch plan at the beginning of the project.
* I would plan more time for the human evaluation because automatic tests cannot fully measure how clear and useful an explanation is.

## Limitations

Our evaluation was small and mostly used well-known opening traps. It was automatic and only tested Russian answers. We did not evaluate English answers.

The application keeps games in memory and has not been deployed online. We also never built the Docker image.

Dictation and speech playback were tested using simulated browser features. I also tested the mobile layout myself.

# Final Reflection — Daryn (Frontend)

## My contribution and what I delegated

I worked on the React and TypeScript frontend, including PGN upload, the review and practice boards, the evaluation chart, move arrows, and the three-language interface. I asked Codex to help implement and test these features. I gave it feedback after opening the site in Chrome and approved merging the board-fit and variation pull requests after reviewing them. I used Codex to organize this account from my project logs.

## What went wrong and how we caught it

When I reported that the evaluation chart still looked the same, Codex found that the local preview was running from a different branch. The new layout became visible once the preview loaded the right branch. A command test also caught Codex treating the Kazakh phrase “үздік жүріс” as a numbered move. The fix made the numbered form require a number. [Frontend completion log](agent-logs/2026-12-15-frontend-finish.md)

During the variations review, a browser test showed that previewing `Nc3` changed the board while the meter kept the previous mate-in-one score. Reproducing that sequence made the review comment specific enough to act on. [Review and polish log](agent-logs/2026-12-14-review-and-polish.md)

## What I would do differently

Codex helped me turn specific browser failures into tests. Next time I would start with a long PGN, a narrow window, and a phone viewport, and verify the served branch before comparing layouts. Our Chrome checks covered 12 screen sizes for board fit. The voice checks used simulated dictation and speech playback, so I would also test those on a physical phone.
