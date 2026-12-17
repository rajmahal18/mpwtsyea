# Session handoff · 2026-12-12

Spy Chase coordinates the MPW Technical Services YEA 2026 physical event. Code baseline main / bb46a70 / 0.10.0. Local changes add organizer-only individual facilitator profiles and account QR previews and downloads through the existing roster, staff, dossier and QR routes. Participant dossier and bulk flows remain separate. Run `node tests/account-qr-integration.mjs` after building for the isolated regression suite.

The operator last confirmed deployment, migrations and initial demo provisioning on December 12. No live verification this session. Official event setup and launch remain pending.

Read [AGENTS](../AGENTS.md), [status](PROJECT_STATUS.md), [architecture](ARCHITECTURE.md), [database](DATABASE.md), [event operations](EVENT_OPERATIONS.md) and [operations](PRODUCTION_OPS.md). Check current Git state. Private runbooks are available separately.

**Next action** — confirm deployment status before testing the production HTTPS origin and scanning a sample printed ID through sign-in. The additional facilitator registrations were verified on 2026-12-12. Do not repeat either import. Station assignments await organizer decisions. Preserve existing identifiers.

Pending decisions include official rules, email delivery, fallback authentication, privacy and recovery readiness. No production access, writes, seeding, infrastructure work, restart, commit, push or deployment authorized. Share only this sanitized context.

## 2026-12-13 interface pass

Local changes on main at 2d6f1d4 refine the existing shell, entry, workspace, Mission Control and shared styles. Dark is the fallback. Explicit light preferences remain supported. Use link-level pending feedback. A root loading boundary changed the unauthenticated workspace redirect from HTTP 307 to 200 and was removed. The disposable integration suite then passed. No production work or commits. Next review the mode disclosure with event operators, state-specific screens and real mobile devices. See [status](PROJECT_STATUS.md).

## 2026-12-13 Mind Games

Local feature on main at 2d6f1d4 with the earlier UI pass preserved. Mind Games is integrated into the existing mode selector. See [operating guide and measured evidence](../MIND_GAMES.md). No production changes, migration, commit or rollout. Next rehearse on physical devices and review the additive migration and operator procedure before any release.

## 2026-12-13 Mind Games ranking update

Finalized round counts now determine placement newest to oldest, including after an automatic wipeout finish. The console, agents, display and export share one comparator. Typecheck, 158 tests, production build, both audits and the isolated 180-agent HTTP suite passed. The suite verified persisted zero counts, early completion, undo and corrected re-finalization. No additional schema migration or live work. Next rehearse a tied finish and compare the projected podium with the CSV.

## 2026-12-13 local QR export

Authorized read-only account QR export completed. Private files remain under ignored exports/. PNG and SVG decoding, A4 PDF counts and ZIP integrity passed. Facilitators had no squad assignments. Verify a physical sample through sign-in before bulk printing. No database writes or deployment.

## 2026-12-13 - Configurable multiplayer modes

Working tree on main from 98eaea1 contains configurable MIND and BET, the additive Bet migration, regression tests and the [operator guide](../GAME_MODES.md). Production build and typecheck passed, 167 tests passed. The isolated 200-agent browser run recorded 4,985 ms p95 for Mind submissions. Next verify a staging rehearsal with realistic timers, venue Wi-Fi, actual roster capacity, facilitator assignment and projector content. No production connection, migration, publication or restart was performed.

## 2026-12-14 | OTP email relay

Local OTP sends use the [HTTPS relay](../README.md#email-code-sign-in). Verified against 98eaea1 plus the OTP patch with local ignored roster inputs. Typecheck, 159 tests including mocked delivery and cleanup, build and both audits passed. No lint script. Migration and seed integration suite skipped. No deployment or live email test. Next isolate this release from pending game changes, configure server secrets and verify delivery after approved rollout.

## 2026-12-14 | Mission Manual Batch 1

Batch 1 is local on b3fba69. Review [game setup](../GAME_MODES.md) before Batch 2. The new BUILD_BET source uses one activity with bridgeWeight 70 and scores keyed by team ID, each containing bridge and bet values out of 100. Set standalone on Best Squad Look. Use absolute survival rankings and enter ranges on each prediction challenge. No database schema change. Verify the deployed revision before saving new JSON configurations. Rehearse judge gestures, projector layouts and the organizer’s quiz scoring basis before the event. No production actions.

## 2026-12-15 | Build and Bet Batch 3 (local patch)

Source archive baseline is b75f9c9. Integrated Build and Bet reuses BetGame JSON and BetLedger with an opt-in procurement draft, catalog confirmation, assigned Quartermaster role scope, wallet transactions, reversals, bridge evaluation, locked carryover, dynamic reserves, per-round minimum and strict agent rotation with a explicit operator-selectable boundary policy. See GAME_MODES.md. Local dependency-free validation: 169 tests passed (transpiled with the available global compiler), strict core TypeScript check passed, HTTP fixture syntax checked. The full Node 24 build, Prisma generation, React/browser tests and disposable database HTTP suite remain pending: this environment has Node 22 and no complete dependency cache. Missing private phase-0 archive and installed Next.js guide were not available. No production access, deployment, database mutation or user repository commit/push. Next run the focused stability pass, then rehearse the full physical workflow before deployment.

## 2026-12-15 | Game UX patch (Batch 3.1)

Layered a scoped Minimal Tactical visual system on top of Batch 3: phase header, BET wager and choice controls, live organizer readiness and minimum previews, Mind Games answer cards and console, projector hierarchy, depot and Bridge score previews. Server rules, API payloads, schema and persistence unchanged by this UI layer. The seven edited/new TSX files parse successfully with TypeScript. Static Chromium layout fixtures passed at 320, 390, 768 and 1440 pixels in light/dark (24 cases; 16 native radio-label checks), not a rendered React integration test. Full Node 24 application typecheck/build, isolated game integration and real-device checks remain pending. No production access or deployment. Use the combined Batch 3 + 3.1 patch against b75f9c9, or the UI-only incremental patch against the earlier Batch 3 patch; never apply both.

## 2026-12-15 | Station ratings

Local Brain and Brawn ratings support 0–10. Apply the reviewed 20261215010000_station_rating_range migration before entering values above five. No production work.

## 2026-12-16 | Squad availability

Local Batch 4 on 819c651 requires migration 20261216010000_gameplay_availability before serving the updated app. Review the migration and rehearse availability before starting games. Keep BOYA locked between rounds. No production work.

## 2026-12-16 | Account switching

Local patch on 5458901 enables switched player and facilitator access for Mind Games, Bridge procurement and BOYA, plus own-squad availability for Commanders. Organizer controls and displays still require returning to a normal organizer session. No new migration. Recheck switching during event rehearsal.

## 2026-12-16 | Organizer workspace UI

Organizer workspace UI on b521513: Bridge has Live operations, Event setup and History & placements; BOYA draft has separate setup and live readiness/start; Mind Games uses matching navigation and a dedicated Projection panel. No server or schema changes. Run local Node 24 typecheck/build and rehearse the organizer and switched participant/facilitator flows before deployment.

## 2026-12-16 Agent Comms candidate

See [Agent Comms](../AGENT_COMMS.md). Offline policy tests passed; full dependency-backed validation blocked. No production changes. Next: local Node 24 validation and isolated HTTP/device rehearsal.

## 2026-12-16 Comms v4 candidate
Responsive Chats header, count-only endpoint and persistent squad read markers are included in the patch against the supplied source archive. No schema changes, dependencies, game-state writes or production operations. Run generation, semantic typecheck, unit tests, build and isolated comms integration; then verify narrow mobile header and authorized unread counts before deployment.

## 2026-12-17 — Dual-key Final Challenge
The optional dual-key protocol preserves existing Final Challenge timer, display, readiness gates, canonical RaceFinalResult and legacy terminal behavior. Configure only after the live race is finished and before starting the finale. Commander enters the shared six-digit ball PIN and receives the four-digit physical lockbox PIN. Commander then submits squad-specific CODE 1 (hidden field serial); any other active participant from the same squad submits squad-specific CODE 2 (badge output), with no partner selection. Both must submit within the configured 3–10 second server reception window. Correct single keys do not award points; failed synchronization and wrong codes can be retried while time remains. Only active participant mode FINAL admits dual actions. Both participants use their individual accounts, not account switching or universal room grants. The additive migration adds two nullable JSON columns, changing no existing outcomes. Actual code values belong in the private operator import, never public source.

## 2026-12-17 Results and judging batch
- Mission: Build and Bet has its own result entry and activity recap, using canonical overall component standings. Complete scores can be independently shared; source revision changes require re-sharing. Existing combined and public releases are not changed automatically.
- Active organizers may be explicitly assigned as judges without changing roles. The private per-judge comparison shows live local drafts and submitted scores; only submissions count officially.
- No schema migration or seed required.

## 2026-12-17 Voting awards
- Optional strict single-winner selection and weighted Cornerstone: each participant ballot counts once; assigned handler choice receives half actual squad participant turnout, including fractional weights. Mixed Congeniality allows up to five unique participant choices from all event roles; one winner per gender.
- Resolve tied leaders before approval; official results remain hidden until shared. Do not change roster or handler assignments during voting.
- 218 unit tests and isolated category/weighted voting API integration passed. Build passed with private roster seed excluded locally (not part of patch). No migration or production writes. Operator SQL creates four initially disabled polls; existing polls or unexpected roster counts cause atomic rejection. Verify voting screens before opening.

- Mind Games: optional self-join lobby, draft setup before event activation, one-tap choice submission, and private host answer editing before publish. Legacy manually selected sessions remain supported.

- Mind Games: optional Live Host Answer mode, configured in the existing lobby. Publish the prompt, then privately choose and lock the host answer; the same server transaction opens the countdown. Accepted listed choices are classified automatically in live mode; free text retains manual validation. Legacy predefined flow remains available. No schema changes.
