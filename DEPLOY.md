# Supervised release checklist

Public procedure template · 2026-12-12. Use the separate, ignored `docs/private/OPERATIONS.md` for host-specific commands, recovery and checkpoints. If unavailable, obtain the approved operator copy before proceeding. This file grants no authorization.

## First installation

1. Confirm approved host, service account, supported Node/npm, persistent PostgreSQL, backups, DNS, TLS and reverse proxy. Route HTTPS through the proxy to the managed Next.js service. Verify forwarding, redirects and intended access policy.
2. Check out the reviewed commit as the application owner. Provision restricted runtime configuration separately using .env.example for variable names. Verify database targets and canonical APP_ORIGIN without printing values. Keep development settings separate.
3. Follow the release steps below. Configure service startup from `npm run start` with approved binding, restart policy and boot enablement. Validate proxy syntax before any approved reload. Confirm certificate and renewal. Initial data provisioning requires separate approval. Never seed on routine updates.

## Each application update

- Develop locally. Complete [README validation](README.md#validation), relevant isolated tests and review. Obtain explicit authorization for commit, push and rollout. No direct server code edits.
- Confirm clean working tree, current and target SHAs, migration diff, service health and maintenance window. Verify backup and recovery path before changes. Preserve a previous build or release. Plan downtime if rebuilding in place.
- Fetch and verify approved main, fast-forward only as the service owner. Stop if the remote advanced beyond the reviewed SHA. Run `npm ci` including build dependencies and `npm run db:generate`. Check `npx --no-install prisma migrate status`. Investigate drift or failed migrations.
- If pending SQL was reviewed and separately approved, confirm target, compatibility and backup, run `npm run db:deploy` once and recheck status. Never use development migrations or reset. Coordinate incompatible changes with downtime.
- Run `npm run typecheck`, `npm test`, `npm run build` and both npm audits. Stop on failure. Verify the release SHA. Request restart approval, check service status and private logs, then test upstream login, HTTPS, redirects and expected external behavior. Confirm authenticated role and QR flows with approved accounts. Record evidence and time.
- For database-only work use [production operations](docs/PRODUCTION_OPS.md). No pull, build, migration or restart is implied.

## Failure and rollback

Keep the previous working release available. Inspect dependency errors, environment presence, migration status, service logs, proxy syntax and upstream health in that order. Redact diagnostics. On failure halt rollout and notify the operator. Verify schema compatibility before approved reactivation of the previous artifact or deployment of a reviewed revert. Repeat health checks. Code rollback cannot undo database writes. For incompatible schemas stop writes under approval and use a separately reviewed repair or tested recovery plan. Never automatically restore over live data.
