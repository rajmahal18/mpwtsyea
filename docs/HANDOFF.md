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
