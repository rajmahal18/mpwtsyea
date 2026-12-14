# Multiplayer game operations

## Mission Manual setup

In Ranking rules, add one Mission: Build and Bet activity with the Build and Bet source. Set its overall weight to 30% and Bridge weight to 70%. Enter both organizer-approved scores out of 100 under Activity results. Keep a missing score blank. Do not add separate championship rows for Bridge or BET. BET standings use coins only. The organizer supplies the normalized score. Mark Best Squad Look as a standalone award.

For Mind Games choose 1–50 sets and 1–30 rounds per set. Prepare questions in play order. The queue holds up to 50 questions at a time. Each new set consumes the previous set’s played questions. Refill in Setup before publishing if needed. Review corrections before starting the next set. This locks the completed set, saves squad ranks and restores the selected roster. Use absolute survivor counts for official play. Lowest sum of completed placement ranks wins, with equal totals sharing a rank pending organizer review.

For official BET, enter a skill category and non-overlapping performance ranges on **every** challenge. Enter the approved reserve and minimum wager. Captains select agents, then predict one inclusive range and wager before the task appears. Lock wagers and reveal the task. Physical results use a measured number. For a quiz, brackets cover the squad’s combined quiz points. Assign one point per item for a correct-answer count. A missing submission fails. Use a reasoned organizer override to record intentional forfeiture as FAIL. Correct predictions return twice the wager gross. Incorrect predictions lose the wager. Representatives cannot be substituted after lock. The final prediction round lifts the reserve, maximum and increment restrictions. Leave brackets blank only for legacy pass/fail play.

## Before opening either game

Use your own active organizer account. The event's existing ORGANIZER role runs both games. Choose the participant mode in Mission Control before creating or changing a session. Set the facilitator mode to Bet on Your Agent as well when using an assigned facilitator. Other event modes and overall scores remain independent.

Open the game in Live operations. Open its projector in another window on the extended desktop. Share only that window. Console data and the private CSV include sensitive questions, answers and roster information. Keep those files out of version control and off public displays.

Each game has one current session per event. End it before duplicating settings or creating another session. Past sessions remain available as organizer CSVs under Results and audit. Changing the mode pauses open timed activities. Returning requires an explicit resume. A deadline that already passed closes on the next authorized reconciliation. Clients interpolate server time locally.

Both forms default to rehearsal. Confirm the selected squad members, captain assignments, settings, effective overrides and saved question count before starting. Copying settings does not transfer answers, standings or funds. A session's rehearsal flag is immutable. Build simulations only in a dedicated rehearsal with consented test memberships.

## Mind Games

See [the operating sequence](MIND_GAMES.md). Default settings are five 15-second rounds, automatic lock, manual progression, zero pre-countdown and zero grace. Grace adds time to the published deadline. With manual lockdown the host closes submissions. Questions accept optional titles, instructions, site-relative images, aliases, individual durations and rule overrides. Enter choices separated by a vertical bar to use single choice. Include the host answer among the choices.

Text defaults to 80 characters, case insensitive, Unicode NFKC and collapsed spaces. The server always trims and strips limited edge punctuation for matching. Revisions are off by default. If enabled, each new accepted submission replaces the previous answer until lockdown. The export contains the final accepted answer for each attempt. Review unresolved groups, merge equivalents and classify before revealing answers. Host matches, invalid entries and missing submissions eliminate by default. Invalid and missing entries can be excused. Spectating and correction of the latest elimination are enabled. Only unused questions can change once the roster is locked. Supply a reason for those edits.

Standings compare every finalized count from newest to oldest. Zeroes persist. Identical histories share competition rank. Optional percentage ranking compares exact ratios at each round using the frozen squad denominators. Neither speed nor original size breaks a tie. The game concludes if everyone is out, at the round limit or optionally when one squad remains. For a first-place playoff choose PLAYOFF and prepare an extra question within the 30-round limit. Only tied survivors can submit. Other squads retain their counts. A tied finish with no survivors remains shared.

Live anonymous bubbles, counts, elimination animations and the squad tracker default on. Early answer labels default off. Both games show portraits, animate reveals and rotate pages every six seconds by default. Reduced motion and audio start off. Sound requires local activation on the projector and defaults to 40% volume. Page rotation never commits a score.

## Bet on Your Agent

1. Select squads and eligible agents including exactly one active captain for each participating squad. Prepare one challenge per round plus any playoff challenge. Choose manual, numeric or quiz evaluation, assign a facilitator if needed and enter the success criteria. Review each round's inherited rules. Override any round including the last one. Save and start.
2. Open representative selection. Captains can revise their own selections. Check acceptances if enabled. Lock selections, then prepare wagers. In legacy play this step reveals the challenge. Challenges stay private until reveal. In legacy play emergency substitution requires a reason and the substitution setting, and closes before execution.
3. Open wagers. Captains see available funds, exact limits, a slider, shortcuts, projected results and confirmation. Lock and reveal the wagers. A hold reserves funds without reducing total balance. The next action starts the challenge.
4. Close execution and review every result. Manual outcomes support pending, pass, fail, optional partial success and void. Numeric comparisons use the entered measurement and support strict, inclusive, exact and inclusive range tests. Quiz scores use weighted points, with 80% required by default. Each representative must pass. A missing quiz fails. Question and option shuffles and post-result response review default off. Correct options stay private. The organizer can override an evaluation with a reason.
5. Finalize, settle once, then publish. Verify balances and ranks. Advance or finish. Export results and the transaction history through Results and audit.

| Setting | Default | Other choices |
| --- | --- | --- |
| Session | 10,000 coins, 7 rounds | 1–30 rounds, starting coins up to 1 trillion |
| Seconds | 60 selection, 45 wagering, 60 challenge | Manual lockdown or timed, optional automatic advancement from selection and wagers |
| Representatives | One agent per round, captain eligible, up to two appearances | Multiple agents, reuse with a cap, required acceptance, early portrait reveal, emergency substitution |
| Wager | 10–100% of current balance, increment 1 | Fixed, starting percentage, current percentage, unrestricted bounds |
| Confirmation | Hidden, confirm once, all-in allowed, zero disabled | Revisions, public wagers, zero with a compatible minimum |
| Missing selection or wager | Skip | Hold for administrator, or minimum for missing wager |
| Insufficient funds | Skip | All-in, zero, administrator decision |
| Empty balance | Spectate | Zero play or recorded automatic or manual recovery, default allocation 1,000 |
| Return | Gross 2×, no bonus, full loss on failure | Partial return off, optional 1×, adjustable loss, fixed bonus, floor/nearest/ceiling rounding |
| Voids and reversals | Refund, latest reversal enabled | Count a void as failure or disallow settlement undo |
| Ranking | Descending balance with shared ranks | Wins, previous balance or an extra first-place challenge |

Bounds use integer arithmetic. The minimum rounds up to a step, the maximum rounds down. Multipliers and percentages use at most two decimals. A successful 30,000 wager on 100,000 returns 60,000 gross and ends at 130,000. Failure leaves 70,000 by default. The safety ceiling defaults to one trillion. Choose a ceiling high enough for later rounds. No coins affect event points.

## Emergency procedure

- For a network interruption pause the open phase. If the operator also loses connectivity, deadlines keep running. Restore access and refresh before acting. Verify server receipts, squad holds, phase and clock. Extend and resume when ready. If manual decisions block a lock, resolve missing entries, skip affected squads or extend and resume. If fairness is compromised, cancel or void and replay as a new attempt.
- For mistaken validation use Mind Games recovery before moving to the next round. Undo restores that round's eliminated agents and removes its active history entry. Revalidate and finalize. For Bet use Reopen review before settlement or Reverse settlement afterwards. Review the compensating entries and restored holds, override with a reason, finalize, settle and publish again. A round void restores the pre-round balance including any recovery grants. Disclosed answers cannot be made secret again.
- For restart or a stale write, reload both displays. Verify the latest revision and audit before retrying. Never edit rows or clear the ledger. If reconciliation fails pause operations and have the authorized operator investigate. End early only after confirming the effect on an open round. Save exports before starting another game.

## Architecture and files

- `src/lib/event-mode.ts`, `src/server/event-mode.ts`, `src/server/lifecycle.ts`, the event-mode API, OrganizerNav, PlayerNavigation and PlayerShell use the existing mode selector, role destinations and pause hooks.
- `src/lib/game-options.ts`, `src/components/GameOptions.tsx` and `src/server/game-report.ts` provide typed settings, inherited fields, presentation cues, audit and organizer CSVs.
- Mind changes span `src/lib/mind-games.ts`, `src/lib/mind-layout.ts`, `src/server/mind-games.ts`, MindConsole, MindGames, MindDisplay, the existing mind-games API and mind.css. Older sessions use defaults for absent settings. The existing database invariant requires an answering deadline. Manual mode uses a distant deadline hidden from clients.
- Bet rules, phase transitions and view types live in `src/lib/bet.ts`, `bet-game.ts` and `bet-view.ts`. `src/server/bet-games.ts` handles permissions, persistence, deadlines and projections. BetSetup and BetGames serve the new event-relative `bet-agent` and `bet-agent/display` routes with bet.css and the corresponding event API.
- `prisma/schema.prisma` and `prisma/migrations/20261213020000_bet_games/migration.sql` add BetGame with a unique current pointer, versioned JSON state and deadline, BetRecord checkpoints, unique BetAttempt responses and append-only BetLedger movements. MindGame, MindAnswer, MindRecord and AuditEntry are reused. No backfill, scoring integration or new service is required.
- Private, uncached polling uses revision keys, jitter and bounded retry delays. Typical intervals are 2.5 seconds for players and 1.2–1.4 seconds for consoles and projectors. Same-origin authenticated writes use server roles, event locks, attempt checks and revision or squad versions. Assessment submissions take shared locks. Organizer transitions and coin operations serialize. A duplicate settlement receives a stale revision conflict and cannot credit twice. Every coin write reconciles balance and holds against summed movements in the transaction. Only the application writes ledger entries. There is no database trigger against privileged edits.
- Tests live in `tests/game-options.test.ts`, `tests/bet-games-integration.mjs`, `tests/mind-games-integration.mjs` and `tests/mind-games-browser.mjs`. After building, run `node tests/mind-games-integration.mjs 200` against its isolated synthetic PGlite fixture. Set `MIND_BROWSER=1` for Chromium browser checks. The local harness cannot certify venue Wi-Fi, actual proxy limits or production resource capacity. Use an approved isolated staging environment for those checks.

## Supervised deployment

Follow [DEPLOY.md](DEPLOY.md) and the private approved runbook. No deployment is authorized by this guide.

1. Review the release diff, migration SQL, target SHA, maintenance window, working tree and service health. Confirm target database and role without printing credentials. Verify a restorable backup and preserve the previous release. Require separate approvals for publishing, database deployment and service restart.
2. As the release owner run `git status --short`, `git fetch origin main`, `git rev-parse origin/main`. Stop unless clean and exactly at the reviewed target upstream. On main run `git merge --ff-only origin/main`, verify `git rev-parse HEAD`, then `npm ci`, `npm run db:generate` and `npx --no-install prisma migrate status`. Stop on drift, failed migrations or unreviewed pending SQL.
3. With migration approval and verified backup, use the managed production migration environment to run `npm run db:deploy` once. Recheck `npx --no-install prisma migrate status`. Never run development seeds or reset commands.
4. Run `npm run typecheck`, `npm test`, `npm run build`, `npm audit` and `npm audit --omit=dev`. Stop on failure. Reconfirm the release SHA. With separate approval restart the existing managed Next.js service via the private runbook. Check process health, private logs, upstream login, HTTPS, redirects and role restrictions. On failure halt rollout and verify compatibility before an approved previous-release reactivation. Keep the additive tables and history intact.
5. Rehearse on a separate event. Check QR sign-in, mode switching, standby and existing workflows. Use two phones and the actual projector. Test selection before reveal, low funds, manual and numeric judging, quiz pass and fail, simulated submissions, disconnected devices, explicit resume, reversal, shared rankings, exports and a fresh official session with reset balances and roster. Confirm actual Wi-Fi capacity before opening the live game.

## Validation on 2026-12-13

- Prisma generation, TypeScript and the Next.js production build passed. All 167 unit tests passed with zero failures or skips. Both npm audits reported zero vulnerabilities. Core integration, Inbox, account QR and Final Challenge exited successfully on isolated fixtures.
- The browser-enabled production-build fixture accepted 200 of 200 Mind submissions, zero duplicates. Elapsed 5,152 ms, median 3,953 ms, p95 4,985 ms, maximum 5,092 ms. The harness sampled peak app RSS of 374 MiB and combined database and driver RSS of 589 MiB during that burst.
- Seven concurrent captain wagers completed in 429 ms. All 196 selected representatives, 28 per squad, submitted assessments in 5,571 ms. The fixture verified restricted projections, assessment retries, competing settlement commands, compensation, balance reconciliation, private exports and fresh official state. Four additional participants were outside the equal-sized assessment roster.
- Both games passed organizer viewport checks at 320, 768 and 1440 pixels, player checks at 320, 390 and 768 pixels and a 1920 by 1080 projector check. These sample live answering and wagering screens. They do not cover all settings combinations or physical devices.
- The load test uses one local origin with synthetic accounts. Real venue throughput, long-duration memory use, service restarts and private infrastructure were not tested. Allow more than five seconds of submission margin in rehearsal. Assess the actual venue before using tight timers. Images use approved site-relative paths. Session configuration is bounded by the API payload limit. Large rosters with unusual rule overrides require rehearsal to verify that enough eligible representatives remain for later rounds.
