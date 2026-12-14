# Operation: Mind Games — Don't Think Like Me

This is an individual survival activity inside the existing event. Game Master access uses an active organizer membership and the organizer's own session. The app has no separate global superadmin role for this workflow.

## Operating the event

1. Activate **Operation: Mind Games** as the participant mode in Mission Control before creating or changing the session. See [configurable game modes](GAME_MODES.md) for overrides and rehearsal controls. In **Live operations → Mind Games**, open the projector in a new tab. Move that tab to the extended display and enter fullscreen. Keep the signed-in organizer computer under operator control. Share only the display window.
2. Prepare a **Rehearsal** first. Use **Official** only for the real competition. Choose a title, 1–30 rounds and 5–600 seconds per round. Defaults are five rounds and 15 seconds. The roster selector lists active participants assigned to this event's squads. Review selected totals and counts per squad. Add questions, answers and optional comma-separated aliases. Preview prompts, then create the session. Use **Setup** and **Save configuration** for later edits.
3. **Start game** freezes the roster. A changed assignment after that point does not move an agent to another squad. Deactivated memberships cannot submit. An excluded participant cannot submit even if added to the event later. Resolve roster issues before starting. Starting requires a nonempty selection and enough questions.
4. Confirm participant mode remains active. Facilitators in this mode go to standby. Wait for devices to connect before starting the countdown. Switching modes does not sign users out.
5. **Publish question** locks the question and secret answer. After the audience is ready, **Start countdown**. By default, one accepted response per person, including captains. Duplicate identical retries are safe during answering. The database clock decides arrival. A disconnected client cannot submit retroactively.
6. **Lock submissions** or allow time to expire. Open **Validation**. Compare the original submissions and agents, merge equivalent groups and classify all unresolved groups. Default normalization uses NFKC, case folding by lowercasing, whitespace collapsing and limited edge punctuation removal. Exact normalized host answers and configured aliases must remain matches. No fuzzy matching. Use individual exceptions only for invalid or missing submissions.
7. **Reveal answer groups**, pause for the audience, then **Reveal host answer**. Review decisions before **Execute elimination**. By default, matching, invalid and missing submissions eliminate. The latter two can be excused with a recorded reason. If everyone is eliminated, the game immediately concludes and shows final standings. Otherwise click **Mission Debrief** to show results and conclude at the round limit.
8. **Projection** selects summary, newly eliminated, all eliminated, survivors or standings. Use previous/next page for large groups. Projection changes do not change outcomes. **Prepare next round** closes the undo window. At completion, export the CSV before creating another session.
9. Switch the event back to the desired mode. Compare finalized survivor counts from newest round to oldest. The higher count at the first difference wins, even when all squads now have zero survivors. Identical histories share competition ranks (1, 1, 3). Under the default absolute strategy, starting size and percentage never decide placement. Percentage ranking is an explicit pre-game option. Timing never breaks ties. With no finalized rounds, no winner is declared. The CSV includes each finalized round in chronological order. No race ledger, award, voting, judging or overall score is written.

A rehearsal is a separate persisted game, using authenticated volunteers or organizer-simulated submissions for selected test memberships. Use a dedicated demo event to avoid interrupting an official event's navigation. Never use production agent accounts for synthetic load tests. Only one current session exists per event. A new session can replace a completed one, never a running one. The previous game and its submissions remain stored, inaccessible to normal live routes.

## Pre-event rehearsal

- Confirm the approved roster, squad colors, avatar fallbacks, projector resolution, extended desktop and operator account access. Check event mode and HTTPS login on two physical phones. Check time synchronization and proxy capacity with the operator.
- Test two questions with a match, an alias, a valid duplicate, a missing answer and an invalid answer. Test a manual merge and a reversal. Confirm that the projector shows only anonymous groups before the label reveal.
- Refresh after an accepted response, disconnect and reconnect, switch away during countdown, then return. Confirm that remaining time is frozen and explicit resume is required. Check a deadline without the organizer tab open.
- Inspect a full projector page, check reduced motion, then test elimination, spectator access, undo and a replay. Run a round with no submissions and inspect the all-eliminated state. Verify that squads surviving longer place higher, first-round wipeouts produce joint winners, and the export agrees with the screen.
- End the rehearsal. Start a fresh official session only after confirming the correct event, participant selection, questions and timing. Close the console on any shared display.

## Emergency operations

- **Connectivity outage.** Pause immediately or switch participant mode away. Verify the paused phase. If time has expired, proceed to validation or cancel for replay. Keep the operator console open for status, restore connectivity, have agents sync, check submitted totals, extend time and explicitly resume. Never ask agents to submit a second different answer.
- **Bad question or compromised secret.** Use **Recovery → Cancel round for replay**, record why, then edit the unused question in Setup. Publish a replacement with a new secret. A replay receives a new attempt number. Previous responses remain stored and cannot count toward it.
- **Bad validation.** Before finalization use **Return to validation** if necessary. Reset validation to undo merges and exceptions, then review again. After finalization use **Undo last elimination** before preparing the next round or creating a new game. This restores only that round's eliminated agents. Revalidate, reveal and finalize again. Disclosure cannot be reversed. No arbitrary revival or rollback across later rounds is available.
- **Abandon session.** End early with confirmation and a reason. An unfinished attempt is preserved without additional eliminations. Export the completed standings. If already beyond the permitted rollback boundary, stop and escalate to the authorized operator. Never edit live scores or records by hand.
- **Restart or stale state.** Reopen the console and projector. Sync before issuing another command. Duplicate or stale organizer revisions are rejected. An expired deadline is reconciled on the next authorized read even without an administrator. A restart does not freeze an unpaused deadline.

## Engineering notes

The event selector uses MIND alongside existing modes. The event route and player shell retain their existing mode checks and navigation updates. The participant page, organizer console and display use private, uncached HTTP snapshots. Normal foreground polling is about 2.5 seconds for players and 1.4 seconds for the console and projector, plus jitter. Hidden tabs stop polling. Reconnect uses bounded backoff and a fresh snapshot. Browser countdowns interpolate a server clock sample locally. They never decide eligibility.

The unchanged player path checks membership, current game version and the user's own receipt without loading the game document. The organizer and projector receive anonymous aggregate updates during answering. No response writes an event revision or broadcasts the roster per submission. Reveal labels can naturally include a submitted word equal to the secret, but no host identification or match flags are sent until the host reveal. The display has no mutation endpoint or admin payload. It runs in a trusted organizer browser, not a separately permissioned kiosk account.

The migration is additive. MindGame contains one current pointer per event, typed session configuration, the roster snapshot, current decisions, counters, projection settings, phase and timing. MindAnswer stores the last accepted original and normalized answer per attempt with a unique game/attempt/membership constraint. MindRecord records attempt checkpoints including cancellations and reversals. Existing AuditEntry records the organizer, action, affected game, revision, attempt, decision identifiers and correction reason. Only server-owned data becomes the active roster. Do not publish exports or copy private data into issue reports.

Admin mutations take the existing event write lock, check the expected session and revision, and update atomically. Submissions obtain a compatible shared lock, then insert conditionally against the database clock. Mode departure and event archival use the same serialization point. The event-wide run reset is separate from this game. Cancel or end a session explicitly. The app uses its existing database and proxy. No WebSocket support, new infrastructure, scheduler, paid service or AI integration is required.

## Local validation

Run from the repository root using the project's supported Node version and installed dependencies. Keep the loopback fixture ports free. The load driver starts a built Next.js server, creates a new in-memory PGlite database, applies migrations and inserts synthetic users, squads and independently authenticated session fixtures. It never accepts a remote target.

```powershell
npm.cmd run db:generate
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd audit
npm.cmd audit --omit=dev
node tests/mind-games-integration.mjs 180
$env:MIND_BROWSER='1'
node tests/mind-games-integration.mjs 8
Remove-Item Env:MIND_BROWSER
node tests/integration.mjs
node tests/inbox-integration.mjs
git diff --check
git status --short
```

The argument accepts 4–200 users. Set CHROMIUM_PATH for a local Chromium executable when the platform default is unavailable. Use the browser flag for functional checks only. The load burst sends parallel authenticated HTTP posts and verifies reconnect snapshots, persisted counts and elimination totals. It reports client timing and sampled process memory. The single-connection disposable database, local machine and loopback network are not a VPS capacity guarantee. The test bypasses interactive login by inserting valid disposable sessions. The separate regression suite tests real login.

## Controlled release

Follow [DEPLOY.md](DEPLOY.md) and the authorized private runbook. This document grants no operational approval.

1. Review the exact release diff, including the existing UI work, schema and [migration](prisma/migrations/20261213010000_mind_games/migration.sql). Obtain separate approvals for commit, push, deployment, database connection, migration and service restart. Confirm the deployed SHA, target SHA, service account, production target and maintenance window privately. Verify a restorable backup and keep the previous build.
2. As the authorized service owner in the release working tree, check the following. Stop on a dirty tree, failed checks, or an unexpected remote revision.

```sh
git status --short
git rev-parse HEAD
git fetch origin main
git rev-parse origin/main
git merge --ff-only origin/main
git rev-parse HEAD
npm ci
npm run db:generate
npx --no-install prisma migrate status
```

3. Verify that the intended target database and deployment role are loaded through the existing deployment mechanism. Never substitute development configuration. Review all pending migrations. Stop on drift or failed migrations. If only separately approved migrations are pending, run the following once, then verify status again.

```sh
npm run db:deploy
npx --no-install prisma migrate status
npm run typecheck
npm test
npm run build
npm audit
npm audit --omit=dev
git rev-parse HEAD
```

4. After approval, use the established service restart command and health checks in the private runbook. Verify private logs, upstream health, HTTPS and real account login. Check the mode selector and read-only display in an authorized demo event. Rehearse before activating the official event. No proxy or container topology changes are needed.
5. On failure, leave the game mode inactive or pause and switch away before rolling back the app. Use the approved previous release and restart procedure. Retain the additive tables. Do not reset, drop or seed production. Failed migration recovery requires the separate operator process.


## Implementation inventory

| File | Work |
| --- | --- |
| prisma/schema.prisma and prisma/migrations/20261213010000_mind_games/migration.sql | Three event-scoped models, constraints and indexes |
| src/lib/event-mode.ts | Added MIND to the existing selector labels and role destinations |
| src/app/api/events/[eventId]/event-mode/route.ts and src/server/lifecycle.ts | Pause or reconcile under the event lock on departure or archival |
| src/components/OrganizerNav.tsx, PlayerNavigation.tsx and PlayerShell.tsx | Console entry and participant mode navigation |
| src/lib/mind-games.ts and src/lib/mind-layout.ts | State rules, normalization, grouping, elimination, ranking and circle placement |
| src/server/mind-games.ts | Authorization, snapshots, commands, recovery, reconciliation and audit |
| src/app/api/events/[eventId]/mind-games/route.ts | Private role-specific reads and authenticated commands, same-origin guard, per-user write limits |
| src/app/events/[eventId]/mind-games/page.tsx, display/page.tsx and mind.css | Protected entry points and scoped responsive styling |
| src/components/MindGames.tsx, MindConsole.tsx and MindDisplay.tsx | Mobile, synchronization, operator controls, export and presentation |
| tests/mind-games.test.ts, tests/mind-ranking.test.ts, tests/mind-games-integration.mjs, tests/mind-games-browser.mjs and tests/fixtures/mind-process.mjs | Rules, HTTP concurrency driver, browser checks and app resource sampling |
| MIND_GAMES.md and docs/{ARCHITECTURE,DATABASE,DECISIONS,EVENT_OPERATIONS,HANDOFF,PROJECT_STATUS}.md | Workflow, invariants, rollout and evidence |

## Local evidence · 2026-12-13

Validation ran in the existing working tree including the prior UI changes. No new package was added. The selector and mode subscription are shared with other activities. The deployment checklist is based on repository guidance only. No live environment was contacted.

The final command sequence included the following checks. Integration runs used separate disposable databases.

```powershell
npm.cmd run db:generate
npm.cmd run typecheck
npm.cmd run test
npm.cmd run build
npm.cmd audit
npm.cmd audit --omit=dev
node tests/mind-games-integration.mjs 200
$env:MIND_BROWSER='1'
node tests/mind-games-integration.mjs 8
Remove-Item Env:MIND_BROWSER
node tests/integration.mjs
node tests/final-challenge-integration.mjs
node tests/inbox-integration.mjs
git diff --check
git status --short
```

The build, typecheck, all 150 unit tests and all four isolated integration drivers passed. Both audits reported zero vulnerabilities. Browser checks used Edge at 320, 768 and 1440 pixels for the console, 320, 390 and 768 for the player, and 1920 × 1080 for the projector. The live bubble appeared without a reload or premature disclosure.

| Authenticated clients | Accepted | Duplicate rows | Burst | Median | p95 | Max | Sampled app peak RSS | Driver + DB peak RSS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 180 | 180 | 0 | 1259 ms | 972 ms | 1217 ms | 1242 ms | 347 MiB | 595 MiB |
| 200 | 200 | 0 | 2230 ms | 1687 ms | 2123 ms | 2181 ms | 371 MiB | 595 MiB |

Both successful bursts verified the persisted total, individual receipts after reconnect, duplicate handling, grouped counts and expected elimination totals. The 180-client run preceded the last presentation and statistics refinements. The 200-client run used the final build. The initial 160-client attempts exposed transaction queue failures on writes and reconnects. The implementation now uses a shorter shared-lock write path and a single indexed player query. The driver spaces scripted organizer operations to respect the write limit.

These are short bursts on a local machine. Physical phones, real Wi-Fi, long-duration memory behavior, production CPU headroom, actual projection distance, extreme label lengths and all stage transitions still require supervised rehearsal. The deployment target, private service names and release SHA must be verified by the operator. Never expose the organizer session as an unattended public kiosk.

## 2026-12-13 Mind Games ranking update

Finalized round counts now determine placement newest to oldest, including after an automatic wipeout finish. The console, agents, display and export share one comparator. Typecheck, 158 tests, production build, both audits and the isolated 180-agent HTTP suite passed. The suite verified persisted zero counts, early completion, undo and corrected re-finalization. No additional schema migration or live work. Next rehearse a tied finish and compare the projected podium with the CSV.
