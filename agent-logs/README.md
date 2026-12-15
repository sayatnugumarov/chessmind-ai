# Agent logs

Key sessions with the agentic coding tools. **Transcripts** are exports of the real sessions
(converted to Markdown, private data redacted); **summaries** are short notes written right after a session.

| Session | Who | Tool | Files |
|---|---|---|---|
| Planning, LLM provider choice, checkpoint backend (Nov 15) | Sayat | Claude Code | [transcript](2026-11-15-planning-and-backend-transcript.md) · [summary](2026-11-15-backend-checkpoint.md) |
| Frontend and first integration (Nov 15) | Daryn | not stated in log | [summary](2026-11-15-frontend-integration.md) |
| PR #1 review, mate explanations, v1.0, history cleanup (Dec 7) | Sayat | Claude Code | [transcript](2026-12-07-review-release-and-history-transcript.md) · [summary](2026-12-07-pr1-review-and-mate-explanations.md) |
| Frontend coach workspace (Dec 8) | Daryn | Codex | [summary](2026-12-08-frontend-coach.md) |
| AI evaluation, mate facts API, deployment (Dec 10–13) | Sayat | Claude Code | [transcript](2026-12-10-evaluation-and-deployment-transcript.md) |
| Voice that reads moves as words, board arrows (Dec 13) | Daryn | Codex | [summary](2026-12-13-voice-arrows.md) |
| Review layout and evaluation bar, with before/after measurements (Dec 14) | Daryn | Codex | [summary](2026-12-14-review-layout.md) |
| Review of Sayat's board-fit, variations and agent-log PRs, with two frontend fixes (Dec 14) | Daryn | Codex | [summary](2026-12-14-review-and-polish.md) |
| Russian, Kazakh and English interface (Dec 15) | Daryn | Codex | [summary](2026-12-15-interface-language.md) |

## Moments worth reading

- **Plan before code** (Nov 15 transcript, start): the agent was told to analyse the repo and wait for approval;
  it noticed the checkpoint was the next day and proposed an MVP-first plan.
- **Agent wrong, caught by a real run** (Nov 15): a wrong test position (hanging queen) and inconsistent
  "best move" between analysis and explanation, found only when running real Stockfish end to end.
- **Proving where an answer comes from** (Dec 7): network log + backend log showed the explanation came
  from `/api/explain`, not the offline demo.
- **A safety rule that made answers worse** (Dec 7): the "don't describe geometry" prompt rule hid *why*
  2.g4 allows mate; fixed by giving the model computed mate facts instead of loosening the rule.
- **Risky git operations done carefully** (Dec 7): backups before rewriting history, verification that only
  commit messages/e-mails changed, `--force-with-lease`.
- **One team's agent testing the other's PR** (Dec 14): Daryn's agent found two real bugs in the variations PR
  (stale evaluation bar, preview reset) and one mistake of its own (it first ran a check that was not on that branch).
- **Not trusting first numbers** (Dec 10): three grading bugs in the evaluation found by reading answers by hand.
- **Secrets** (Dec 13): `.dockerignore` keeps the real API key out of the image; transcripts checked for keys
  and private data before committing.

Where the agent was wrong overall: see the "Where the agent was wrong" section in [DECISIONS.md](../DECISIONS.md).
