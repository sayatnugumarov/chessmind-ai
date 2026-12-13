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

### PR #6 review follow-up

Sayat found that the expanded import form pushed the board below the first screen and
that variations had to be reached inside the sticky column. Codex collapsed the form
after load, anchored the variation buttons below the coach explanation with a portal,
folded optional tools, and put a compact score on the rail. The rail is horizontal under
the board on phones. The test now checks the three desktop elements at zero page scroll.

The regular Fool's Mate flow with analysis and explanation gave these Chrome bounds
at `scrollY = 0`. Positions are top to bottom in CSS pixels. This probe uses the actual
analysis column's height.

| Viewport | Upload card before → after | Board before → after | Coach text before → after | Variations before → after | Page height before → after |
| --- | ---: | --- | --- | --- | ---: |
| 1366 × 768 | 390 → 40 | 646–1202 → 209–707 | 1162–1225 → 219–251 | 1392–1660 → 363–595 | 2478 → 1477 |
| 375 × 812 | 420 → 39 | 767–1091 → 296–635 | 2177–2261 → 918–966 | 1277–1533 → 1076–1304 | 3503 → 2178 |

Both viewports had zero horizontal overflow.
