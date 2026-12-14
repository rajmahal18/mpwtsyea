# Spy Chase · MPW Technical Services YEA 2026

Spy Chase coordinates people, physical station visits, scoring, judging, voting and results. The games take place in person. See package.json and package-lock.json for the current Next.js, React, TypeScript and Prisma versions.

## Documentation

Start with [agent instructions](AGENTS.md), [handoff](docs/HANDOFF.md) and [status](docs/PROJECT_STATUS.md).
Use [architecture](docs/ARCHITECTURE.md), [data model](docs/DATABASE.md), [event operations](docs/EVENT_OPERATIONS.md), [deployment](DEPLOY.md), [database operations](docs/PRODUCTION_OPS.md) and [decisions](docs/DECISIONS.md) for specific tasks.
Historical phase notes and operational details are private and excluded from a public checkout.

## Working now
- Phase 10 lifecycle controls: archive/restore with read-only mutation gates, plus exact-preview destructive reset for Demo / no official results events.
- Active workspace hides archived operations by default; archived history remains accessible and restorable.
- Organizer-only field rehearsal console: HTTPS/camera/network/server checks plus a device-local go/no-go checklist.
- Individual Agent Contact: disabled until an explicit event policy and window are configured.
- Unique interactions or directed commendations, optional recipient consent, limits and reciprocity rules.
- Expiring QR/numeric fallback, identity preview, immutable accepted uniqueness and safe pending retries.
- Private/self/public individual counts, organizer review and zero effect on team race points.
- Mission Control team/station status, attention filters, canonical points and audit history.
- Organizer pause/resume/end/reopen, station availability, visit release and reasoned completion overrides.
- Live reroute preview preserves confirmed/current stops and original assignment history.
- Immutable score correction chain with reversal/replacement entries; all views share effective ledger totals.
- Event announcements and withdrawal, visible in participant/facilitator polling.
- Readiness checks and a real Start operation action close setup and open captain arrival.
- Printable station QR/manual codes; explicit camera permission, camera cleanup and manual fallback.
- Assigned facilitator board: admit/start/finish physical challenges, review fixed/manual results, then confirm.
- Atomic confirmed outcome, score ledger, progression and FIFO queue admission; duplicate retries return the original result.
- Canonical team points and persistent pending confirmation recovery after a dropped response/reload.
- Participant Current mission: first destination, location, directions, team/captain and folded route history.
- Read-only confirmed visit states, queue position, pause/end and explicit Operation complete.
- Private auto-refresh, manual refresh, offline last-confirmed view and reconnect recovery.
- Individual login, event-specific roles and restricted station access from Phase 1.
- Minimal event creation: name + timezone; test-event checkbox is optional.
- Guided preparation checklist; edit event name, dates, codename, welcome briefing and accent.
- Upload a PNG/JPEG/WebP event logo (up to 1 MB), with protected retrieval and preserved proportions.
- Create/edit teams; delete only empty teams.
- Add people as agents, facilitators or event organizers; move agents between teams and choose one captain per team.
- New accounts receive a random temporary password shown once. First-login password change is mandatory. No public signup and no automatic emails/messages.
- Existing accounts are linked without changing their name or password. Removing event access preserves their account and other events. Re-add by email to restore event access.
- Add station names/locations and assign facilitators to selected stations. Configure station briefings, private handler instructions, points, timing and optional capacity/queues in Stations.
- Create fixed/circular/free-roam routes, reorder stops, assign per-team starting stations and inspect saved route previews.
- Route template revisions preserve existing assignments; server validates all event ownership and station rules.
- Delete a Preparing event with an exact-name confirmation. Users and audit history are preserved.
- Organizer-only, same-event validation and transaction-backed audit records. Duplicate management requests do not create duplicate records.

## Fresh Windows / Neon startup
Use Node 24.x and a dedicated development PostgreSQL database.

1. Open the repository root in PowerShell.
2. Run `npm ci`.
3. Run `if (!(Test-Path .env)) { Copy-Item .env.example .env }`. Preserve existing local settings.
4. Set DATABASE_URL to the development pooled connection, DIRECT_URL to its direct connection and APP_ORIGIN to `http://localhost:3000`. Confirm both database targets before applying migrations.
5. Run `npm run db:generate` and `npm run db:deploy`.
6. For a local demo, set SEED_PASSWORD in `.env` to a unique 12–128 character password and run `npm run db:seed`.
7. Run `npm run dev`; open http://localhost:3000.

Demo emails: organizer@example.test, facilitator@example.test and agent@example.test. The chosen seed password is used only when creating new demo accounts. Seed reruns preserve existing passwords and assignments. The demo organizer can create events. Do not seed a production roster.

## Email code sign-in

Set server-only `EMAIL_RELAY_URL` to the HTTPS endpoint in [.env.example](.env.example) and `EMAIL_RELAY_SECRET` to the matching relay secret (at least 32 printable ASCII characters without spaces). Keep both out of client configuration. Preserve `APP_ORIGIN` and the existing Gmail settings for inbox notifications.

OTP delivery uses one authenticated POST with a 55-second timeout. The relay sets the sender. Only a 2xx JSON response with `ok: true` confirms acceptance. A failed or timed-out send invalidates the challenge even if the email arrives later. Password sign-in remains available. No migration is required for this transport change.

## Create a real first organizer without demo data
In PowerShell set `$env:NEW_PASSWORD = '<unique temporary password>'`, then run:

```powershell
npm run admin:create -- your-email@example.com "Your Name"
Remove-Item Env:NEW_PASSWORD
```

Use a new email. It creates an individual event creator, requires password replacement on first login, and leaves event creation to the UI. It refuses to overwrite an existing account. For an existing account, use admin:grant instead. Only a trusted platform operator with database access should run these scripts.

## Organizer flow
Sign in → My events → Create event → Prepare event → Teams & agents → Facilitators.

Add teams, then people. Existing emails keep their own account credentials. For a new account, save the generated password immediately, share it privately yourself, and acknowledge the credential panel. The app sends nothing on your behalf. The recipient signs in and sets their own password before seeing protected event screens.

People are removed from the event, not deleted globally. Choosing a captain replaces the previous captain for that team. Changing a facilitator to another role clears their station permissions. Your own organizer access cannot be removed through this UI.

Configure Stations and Routes, issue printable arrival signs, and have new accounts finish their password change. Start readiness lists remaining issues with fix links. Start operation rechecks everything on the server before opening arrival.

## Password recovery
Self-service password change is available through Password & access. It requires the current password and revokes all sessions after saving. Forgotten/lost credentials still use the operator-assisted reset: set NEW_PASSWORD in the environment and run `npm run user:password -- email@example.com`, then clear the environment value. Reset revokes sessions and requires another password change at first login.

Temporary passwords are never saved in receipts, audit records or plaintext database fields. If a creation response is lost, retry with the same form request: the account is not duplicated, but its password is not displayed again. Contact the platform operator to reset it. Do not submit repeatedly with different emails to work around a lost response.

## Validation
Run `npm ci`, `npm run db:generate`, `npm run typecheck`, `npm test`, `npm run build`, `npm audit`, `npm audit --omit=dev`, `git diff --check` and `git status --short` in order. Use disposable test targets for integration.

`npm run test:integration` builds the app and checks real HTTP/database flows using isolated PGlite, without Neon credentials. It uses loopback ports 3100/5545; stop other processes using these ports first. Browser checks are optional: supply PLAYWRIGHT_MODULE (path to a Playwright core module), and CHROMIUM_PATH if required. Browser screenshots go to QA_OUTPUT or the system temp directory.

`npm run test:theme` runs the theme browser smoke checks against a separate PGlite database on ports 3188/3189/5546. A local HTTPS proxy tests the production Secure cookie without weakening application settings. It checks the roster import and repeat import, browser sign-in, mobile tabs, decorative layer positioning, theme assets, keyboard focus, QR surfaces, printing, reduced motion and page overflow at 320/390/768/1440px. Set CHROMIUM_PATH to a Chromium browser executable and OPENSSL_PATH to OpenSSL if needed; Windows defaults to Microsoft Edge and Git's OpenSSL. Screenshots and check results are written to `.tmp/stability-evidence/`. It does not seed or change the configured application database.

See [current status](docs/PROJECT_STATUS.md) for dated validation evidence. Historical phase and rehearsal notes are in the private archive.

## Release gate
Field approval requires real-phone, printed-QR, venue-network and multi-team rehearsal. Follow [event operations](docs/EVENT_OPERATIONS.md) and the private field rehearsal checklist.

## Dry run: random first stop, then captain choice

While Preparing, open Routes, create a Free roam template with every required station, then open Team routes > All teams. Choose that template, click Randomize first stations, review every team's first stop, and Save all team assignments. Starts are distributed evenly across stations, with random team and station order. Saving replaces every team's route assignment atomically; stale previews are rejected. Per-team assignment remains available in the individual team tabs. A saved start is required until facilitator-confirmed completion; remaining stations then open for captain choice. Existing free-roam assignments with no start keep their original behavior. No database migration is needed.

Configure each station's capacity (for example 1 team) and optional queue in Stations. With no capacity limit, busy stations can still accept teams. Mission shows Available / Full / Paused, active teams and queued teams; it refreshes every 10 seconds. Viewing a destination is not a reservation. The captain scans or enters the station code at arrival, where the server checks capacity again. Use a Demo event and follow the field rehearsal runbook through results finalization.
