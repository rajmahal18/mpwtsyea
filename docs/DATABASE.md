# Database contract

Source of truth is [schema.prisma](../prisma/schema.prisma) plus applied migration SQL and server checks. Reviewed at bb46a70.

| Records | Invariants to preserve |
| --- | --- |
| User, Session, EmailOtp, LoginAttempt | Unique email, stable User.id, active account, salted scrypt password, hashed session token and OTP, expiration and attempts. Password validation accepts 12–128 characters. Respect forced changes and revocation. |
| Event, EventMembership, Team | One membership per event/user pair. Roles are ORGANIZER, FACILITATOR and PARTICIPANT. canCreateEvents is a separate user capability. Team association must belong to the event. Preserve active state and captain selection. |
| FacilitatorAssignment, SquadHandler, JudgingAssignment | Station grants are unique per membership/station pair. Verify same event and active role. Squad handling and judging grants are distinct. |
| RoutePlan, TeamRouteAssignment, StationVisit, StationLineup, StationVisitPlayer | Preserve assignment history, arrival order, eligible participants, timers, capacity and confirmed stops. |
| StationOutcome, ScoreLedgerEntry, ScoreCorrection, TimePenaltyEntry | Preserve matching event/team/station/outcome, append corrections through the application and retain actor history. |
| VotingEvent, VotingBallot, VotingChoice, JudgingContest, JudgingScore | Preserve eligibility, windows, assignments, uniqueness and result visibility. |
| FinalChallengeTeam, FinalTerminalGrant, RaceFinalResult | Preserve team isolation, PIN hashes and session-specific terminal authorization. |
| AuditEntry, ManagementReceipt, ResultRevision, ResultSharing | Preserve attribution, retry safety, revision and publication records. |

Printed account paths derive from User.id in src/lib/player-access.ts. Recreating accounts changes printed links. A squadRole label does not grant captain privileges. Removing membership access and deleting an account have different consequences.

Direct writes can skip active-user checks, assignment cleanup, captain replacement, session revocation, audit receipts, queue promotion, ledger corrections and overall result invalidation. Foreign keys alone cannot enforce these workflows. Prefer the application. Follow [operations](PRODUCTION_OPS.md) for exceptions.

## Migrations

Prisma CLI reads DIRECT_URL before DATABASE_URL in prisma.config.ts. Runtime uses DATABASE_URL. Verify both targets explicitly. Never rely on fallback selection. Keep released migrations immutable. Review new SQL for locks, data loss and rollback compatibility on an isolated copy. Generate the client with `npm run db:generate` and apply reviewed pending migrations only through [deployment](../DEPLOY.md). Generation does not migrate or seed.

## 2026-12-13 Mind Games

MindGame.currentFor is unique and must equal its event ID when set. Completed historical sessions lose the pointer only when replaced. MindAnswer is unique by game, attempt and membership. New attempts retain prior originals. The event write lock serializes mode changes, archive, expiry and organizer revisions against shared-lock submissions. MindRecord checkpoints and AuditEntry retain correction evidence. Rehearsals, official survival and existing event scores are separate.

Each finalized MindGame.data.history entry contains a survivors map keyed by frozen squad ID, including zero counts. Finalization and undo checkpoints retain the counts in MindRecord. Undo removes the last live history entry, and re-finalization recomputes it. Older entries without this map are reconstructed from elimination rounds and backfilled on the next finalization. No extra SQL migration is required.

## 2026-12-13 - Configurable multiplayer modes

The additive 20261213020000_bet_games migration introduces BetGame, BetRecord, BetAttempt and BetLedger. Each event has at most one current BetGame. Attempts are unique by game, attempt number and membership. Ledger keys include revision and sequence. Signed movements reconcile both holds and balance in the same transaction. Corrections append compensating entries. Mind session JSON supports optional rules and question overrides with legacy defaults. Authorized revisions replace the accepted answer before lockdown. See [game modes](../GAME_MODES.md).

## 2026-12-14 | Mission Manual Batch 1

Mission Manual settings use existing JSON columns. OverallRanking supports one BUILD_BET event with bridgeWeight and per-team scores containing bridge and bet. Missing inputs keep approval pending. The component uses weighted normalized scores directly. JudgingContest.config.standalone excludes team awards from new championship links. MindGame stores priorSets as immutable squad results on set advancement and keeps attempt numbers increasing across sets. BetGame stores optional challenge ranges and team predictions alongside existing reservations. Legacy challenges without ranges retain pass/fail evaluation. See [game operations](../GAME_MODES.md).

## 2026-12-15 | Build and Bet integration

The integrated depot is stored in the existing `BetGame.data` JSON as a catalog, confirmed settings, authorized facilitator membership IDs, squad IDs, ordered procurement transactions and bridge results. Draft updates preserve the depot. All writes reuse the event row lock, session revision and audit entry transaction; request identifiers prevent duplicate procurement transactions. Corrections append compensating entries. At `start`, the locked depot is replayed into the existing `BetLedger` using INITIAL_ALLOCATION and signed DEPOT movements. The resulting team balance is the opening bankroll; a second start or post-start procurement write is rejected. The existing ledger sum checks cover the replay and subsequent settlements. No new columns, models, grants or migration files are required. Bridge measurements and normalized championship inputs are distinct; authorized organizers still enter the latter in OverallRanking. No direct production data updates are part of this change.

## Gameplay availability

EventMembership.gameplayExclusions defaults to an empty list. ALL, BET, MIND and RACE affect eligibility only. Keep BOYA availability frozen throughout a started session, including between rounds, so the unused-agent pool cannot be manipulated. Mind Games retains its roster across sets. A Commander excluded from playing still manages the squad. Do not remove historical participation or change account permissions to mark an absence.

## Dual-key finale
`20261217020000_dual_finale` adds nullable `FinalChallenge.dualConfig` and `FinalChallengeTeam.dualState` JSON. The config stores a hash of the shared six-digit PIN and two hashes per squad for the activation codes, plus the displayable four-digit physical lockbox PIN. Normal API projections expose neither hashes nor activation codes. The commander alone receives the box PIN after the initial unlock in FINAL mode. A team row stores the unlocking captain, unlock state, pending activation role/actor, receipt timestamps and last feedback; the existing event lock and management receipts serialize writes and keep canonical race results idempotent. Legacy null configuration retains the original protocol. Any active non-captain member may provide CODE 2; two non-captains cannot complete a synchronized pair.
