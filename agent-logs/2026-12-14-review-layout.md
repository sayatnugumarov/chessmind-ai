# Review layout and evaluation bar with Codex

## December 14, 2026

Daryn asked for a review layout and evaluation bar, with measurements suitable for the
defense. Codex fetched main at `914f07a`, which already included voice and arrows from
PR #4. The layout and evaluation changes were made in separate commits on the new branch.

### Measurements

The same headless Chrome probe opened the built-in Fool's Mate demo at each viewport.
It set the analysis column's minimum height to 1,600 px to provide a consistent scroll
range, aligned the position panel near 16 px from the top, and scrolled another 180 px.
All values below are CSS pixels. Board size is the outer width and height of the square grid.

| Viewport | Board side before | Board side after | Panel top after scrolling, before | Panel top after scrolling, after |
| --- | ---: | ---: | ---: | ---: |
| 1440 × 900 | 591.8 | 599.5 | −164.1 | 16.0 |
| 1366 × 768 | 551.5 | 556.5 | −164.1 | 16.0 |
| 1280 × 620 | 504.5 | 409.0 | −164.1 | 16.0 |
| 390 × 844 | 354.0 | 339.0 | −164.1 | −164.1 |

At 1280 × 620 the board bottom at the scroll anchor moved from 611.4 px to 516.0 px.
None of the four viewports had horizontal overflow. The phone layout continued to scroll
with the page.

### Corrections and verification

The first sizing pass measured the sticky column before the rail took up any horizontal
space. Codex repeated the full probe with the rail present and recorded the final widths.
The first attempt to insert the evaluation browser assertions had a quoting error in
the editing command. It changed no files, and Codex reran the edit with simpler quoting.

The frontend build, speech and evaluation unit tests, coach command checks, API integration
check, and Chrome regression passed. Chrome verified the red arrow orientation on flip, the
evaluation fill moving with the orientation, the empty rail in a variation, and the
red d8–h4 reply after 2. g4. Speech playback was simulated. All 65 backend tests passed
with the project's local Stockfish executable.
