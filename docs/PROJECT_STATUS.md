# Project status · 2026-12-12

| Evidence | Last known result |
| --- | --- |
| Local inspection | main at bb46a70, app 0.10.0, Next.js 16.5.1, React 19.2.9, Prisma 7.10.1, Node 24.x target. 41 migration files. |
| Previous remediation | Event mode prop typing fixed, organizer profile externalized, lockfile patched. Scoped effect override remains under review for future Prisma upgrades. |
| Prior validation | 146 unit tests passed, typecheck and build passed, both npm audits clean. Local isolated integration and final challenge suites passed. Historical evidence only. |
| Operator report | Supervised deployment of bb46a70 and initial provisioning confirmed on this date. All 41 migrations applied. Service and login checks passed then. Current live state and public availability unverified. |
| Facilitator account QR · local only | Organizers can open individual facilitator profiles from Event staff and Field facilitators, preview the sign-in QR and download PNG/SVG. No bulk changes. Typecheck, 146 unit tests, production build, both audits (zero findings), isolated integration and account QR suites passed. Chrome at 360 and 1280 px confirmed both entry points, previews and downloads. No production verification or rollout. |

## Open work

- Returning and additional facilitators registered 2026-12-12. Memberships verified after commit. Assignment and login acceptance remain pending. Participant QR and printed ID verification remain the operator's immediate field priority.
- Confirm official mechanics, station setup and facilitator access. Initial demo settings carry no official approval.
- Resolve email delivery, fallback authentication, public history privacy review, host advisory review, fresh backups and tested recovery.
- Production authentication, real-device browser acceptance, concurrent load testing and public launch remain pending. Recheck dependencies before release.

See [handoff](HANDOFF.md) and [decisions](DECISIONS.md). Keep live evidence and operational details private.

## 2026-12-13 local UI validation

The case-file stylesheet supplies theme roles, shell measurements and shared controls. All 40 page modules have titles. No new packages, schema, API or authorization changes. Local validation passed dependency installation, Prisma generation, typecheck, 146 tests, production build, both dependency audits and isolated PGlite integration. A temporary Edge harness using the disposable theme fixtures exercised 40 route patterns at 320, 768 and 1440 CSS pixels. No document overflow was measured in 141 samples. Some paths showed restricted or unpublished content. Standby was also checked with an assigned participant. Targeted checks followed for colors and compact controls. This is not full WCAG certification or physical-device acceptance. Role-specific states, printed materials, projector legibility and remaining legacy styling need review before rollout.

## 2026-12-13 Mind Games

Local validation passed typecheck, 150 unit tests, production build, both npm audits, isolated main, final challenge, inbox and Mind Games suites. Edge verified player, organizer and live projector layouts. A 200-user synthetic authenticated burst accepted 200 with zero duplicates and a 2123 ms p95 locally. Early 160-user transaction queue failures were addressed before the final test. Production capacity and real-device acceptance remain unverified. See [evidence](../MIND_GAMES.md).

## 2026-12-13 Mind Games ranking update

Finalized round counts now determine placement newest to oldest, including after an automatic wipeout finish. The console, agents, display and export share one comparator. Typecheck, 158 tests, production build, both audits and the isolated 180-agent HTTP suite passed. The suite verified persisted zero counts, early completion, undo and corrected re-finalization. No additional schema migration or live work. Next rehearse a tied finish and compare the projected podium with the CSV.

## 2026-12-13 local QR export

Authorized read-only account QR export completed. Private files remain under ignored exports/. PNG and SVG decoding, A4 PDF counts and ZIP integrity passed. Facilitators had no squad assignments. Verify a physical sample through sign-in before bulk printing. No database writes or deployment.

## 2026-12-13 - Configurable multiplayer modes

Local changes on main from 98eaea1 extend Mind Games and add Bet on Your Agent. Typecheck and production build passed, 167 unit tests passed, both dependency audits reported zero vulnerabilities. Isolated core, Inbox, Final Challenge and multiplayer suites passed. The browser-enabled 200-agent run accepted 200 Mind answers with zero duplicates and processed 196 quiz attempts across seven squads. No production actions. See [validation and release notes](../GAME_MODES.md).

## 2026-12-14 | OTP email relay

Local OTP sends use the [HTTPS relay](../README.md#email-code-sign-in). Verified against 98eaea1 plus the OTP patch with local ignored roster inputs. Typecheck, 159 tests including mocked delivery and cleanup, build and both audits passed. No lint script. Migration and seed integration suite skipped. No deployment or live email test. Next isolate this release from pending game changes, configure server secrets and verify delivery after approved rollout.

## 2026-12-14 | Mission Manual Batch 1

Mission Manual changes are local only. Prisma validation and generation, TypeScript, 172 unit tests, production build and both audits passed. Disposable PGlite HTTP checks passed with 14 agents and seven captains, including set advancement and hidden task checks. An initial report typing issue was fixed and the extended test separates operator write windows. Physical-device and browser acceptance remain pending. No migration, deployment or live configuration.

## 2026-12-15 | Integrated Build and Bet (local patch only)

Implemented opt-in unified procurement/Bet game against uploaded b75f9c9 source. No schema change. Existing normalized BUILD_BET scoring preserved; conversion, free toolkit composition, roll weight and load qualification details remain organizer-confirmed. 169 available unit tests and strict core typecheck passed using global TypeScript and Node 22; full dependency installation, application build and HTTP/browser suite were unavailable locally and require the Node 24 stability pass. Added a disposable HTTP integration fixture. No production access or writes.

## 2026-12-15 | Game UX (local patch only)

Minimal Tactical styling scoped to BET, Mind Games and integrated depot/Bridge screens. Added phase guidance, direct-choice tiles, wallet metrics, organizer readiness and round-minimum previews. Existing game commands and server validation retained. TSX syntax checked; 24 static Chromium layout cases and 16 native radio-label checks passed. Real React build, isolated DB integration, projector and physical-device interaction tests are still pending. No new packages or migrations.

## 2026-12-15 | Station ratings

Station rating range patch on 33bc535 passed typecheck, 181 tests, production build, isolated PGlite constraint and form checks, and 320/390 px rendered fixtures. Seed-based suites skipped. Migration pending.

## 2026-12-16 | Squad availability

Local availability pass fixed the Mind Games early-end lock and BOYA management-only counts. Prisma validation and generation, migration with an existing membership, typecheck, 183 tests, build and isolated 14-agent browser/HTTP suite passed. Commander and organizer availability checked at 320 and 390 px. No live validation.

## 2026-12-16 | Account switching

Typecheck, 183 unit tests, build, 30 local role and mode switch/return checks and isolated 14-agent HTTP and browser suite passed. Switched HTTP submissions covered Mind Games answers, Bridge requests, BOYA nominations and availability. Cross-event, wrong-squad and stale session requests were rejected. No production access.

## 2026-12-16 | Organizer workspace UI

Organizer workspace UI: changed four client TSX components and scoped CSS. Syntax transpilation and patch verification only; full application typecheck/build and browser verification remain pending (dependencies unavailable in the editing environment). No production access.

## 2026-12-16 Agent Comms candidate

Added isolated text/voice channels and organizer-controlled access. Eleven new unit tests and five mode regressions passed offline; full Prisma, typecheck, build and HTTP/browser checks pending. See [Agent Comms](../AGENT_COMMS.md).

## 2026-12-16 Comms v4 candidate
Header no-wrap and responsive icon-only mobile layout, 15-second visible-only unread polling, existing-table namespaced squad markers, organizer navigation badge and isolated integration assertions. Source-level syntax and patch application checks only; full semantic typecheck, build, database integration, browser layout and production load remain unverified in the archive environment. No migrations or live operations.

## 2026-12-17 — Dual-key Final Challenge patch
Additive, opt-in finale mode. Shared numeric ball and lockbox PINs, distinct per-squad alphanumeric activation codes; captain opens the lockbox and submits CODE 1, any other active squad account submits CODE 2. No partner selection. Server-timed dual activation and idempotent canonical scoring. No production update or data mutation performed. Physical two-phone network timing must be checked on site; choose a wider initial window if needed.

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
