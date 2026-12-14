# Architecture

Reviewed 2026-12-12 at bb46a70. See [database](DATABASE.md) for invariants and [event operations](EVENT_OPERATIONS.md) for field use.

| Boundary | Responsibility |
| --- | --- |
| src/app | Next.js App Router pages, server actions and HTTP handlers under api. Public results require explicit publication policy. |
| src/components | React shells, navigation, forms and polling. Shell resolves initial status. PlayerShell consumes EventModeStatus and useEventMode refreshes it on focus, visibility and a ten-second interval. |
| src/lib | Shared validation, event-mode destinations, account QR paths and server-only auth/database helpers. Respect server-only imports. |
| src/server | Event-scoped services for management, readiness, race, score, judging, voting, inbox, contact, result sharing and lifecycle. |
| prisma | PostgreSQL schema, ordered SQL migrations and separate seed entry points. PrismaPg connects through src/lib/db.ts. Generated client lives under src/generated/prisma. |

## Request path

1. Password or email OTP handlers under src/app/api/auth establish an individual session. An account QR resolves a player page. The identifier alone cannot authenticate. Email delivery depends on configuration.
2. src/lib/auth.ts and src/server/session-access.ts validate cookie-derived token hashes, expiry and active users. Switched sessions require a valid active parent organizer and active memberships in the acting event.
3. Resolve event, membership, role, assignment, archive and workflow constraints server-side. Never authorize from a visible tab or a client-supplied role. Restrict organizer previews, switched accounts and result audiences independently.
4. Event mode controls navigation for participants and facilitators. AUTO, STANDBY, RACE, JUDGING, VOTING, FINAL, MIND and RESULTS are distinct from persisted event states. Focused judging can temporarily replace field navigation.
5. Management and control services handle configuration and live interventions. Race and score services coordinate visits and ledger writes. Results, overall ranking and sharing services handle revisions, audience and publication. Lifecycle handles archive and restoration separately from scoring.

Trace regressions from route to service to schema. Use tests/event-mode.test.ts, tests/integration.mjs and tests/final-challenge-integration.mjs as executable examples.

## Mind Games (2026-12-13)

The existing mode controller routes MIND participants to the event game and facilitators to standby. An organizer controls the session through Live operations. One private HTTP API returns role-specific snapshots and small updates. Players use an indexed membership and receipt query. The display has read-only access. PostgreSQL owns timing, roster snapshots and outcomes. No extra worker or messaging service is needed. See [operating guide](../MIND_GAMES.md).

## 2026-12-13 - Configurable multiplayer modes

The MIND and BET modes use the existing event selector and membership roles. Timed activity pauses under the event lock when leaving a mode. Organizer controls use optimistic revisions. Shared locks protect answer and assessment submissions. Only audience-specific projections leave the server. See [game modes](../GAME_MODES.md).
