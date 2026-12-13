# Voice and board arrows

Codex implemented browser voice selection, spoken SAN, and a contextual arrow overlay
on the frontend branch. The regression checks use the sample game with a real Stockfish
process to verify the mate reply from d8 to h4, flipping, and playback control. Speech is
simulated in the browser test, with separate assertions for the spoken text.
