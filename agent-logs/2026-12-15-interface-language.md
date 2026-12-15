# Interface language — 2026-12-15

Daryn asked Codex to put a language control near the top of the ChessMind AI site.
I added Russian, Kazakh, and English options, saved the preference in the browser and
localized both workspaces, the demo and exported report labels. The backend
still supplies live coach explanations in its configured language.

Chrome tests checked switching on a phone-sized viewport, reloading into the
selected language and returning to Russian. With a real Stockfish game, I
changed languages while a variation was open and checked that its board and
selection survived. The production build, frontend scripts and 73 backend
tests passed.
