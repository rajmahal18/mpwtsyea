# Spy Chase · MPW Technical Services YEA 2026

Coordinate a physical event. Keep station games outside the app and business configuration in event data. Never copy the old generic activity engine or UI.

## Start each session

1. Read this file and applicable nested instructions, then [handoff](docs/HANDOFF.md) and [dated status](docs/PROJECT_STATUS.md). Check branch, HEAD and working changes. Preserve unrelated edits.
2. Read [README](README.md), [architecture](docs/ARCHITECTURE.md), [decisions](docs/DECISIONS.md) and relevant [event](docs/EVENT_OPERATIONS.md) and [database](docs/DATABASE.md) guidance. Verify behavior in source.
3. Before extending the app read `docs/phase0/PRODUCT.md` and `docs/phase0/DESIGN.md` from the private archive. Request them if missing. Read the installed Next.js guide below before coding.
4. Before operational work read [deployment](DEPLOY.md), [operations](docs/PRODUCTION_OPS.md) and the authorized private runbook. Missing context or prior approval is never permission to act.

## Engineering

- Check active individual identity, event membership, required role and assigned station on the server for every protected page, API and action. Keep server logic in src/server, shared rules in src/lib. Preserve atomic, idempotent outcome, ledger and progression writes. Keep Agent Contact separate from team scores and disabled until policy is chosen.
- Explain hierarchy before UI changes. Use shared spy tokens, readable actions, compact tabs, simple lists and detail views. Preserve mobile safe areas and avoid horizontal scrolling except navigation tabs. No pretend controls.
- Follow README validation for code changes. Run affected integration tests only on explicitly isolated disposable databases. For documentation check links, ignore boundaries, diff and status. Report failed or skipped checks, assumptions and risks.

## Production boundaries

- Never expose, print, transmit or commit secrets, password-bearing URLs, private keys, tokens, password hashes or personal participant information. No credentials even in private Markdown. Never stage private files. Keep infrastructure details private.
- Keep Neon development `.env` separate from self-hosted production. For operator access explicitly load only `PROD_DATABASE_URL` from `.env.production.ops`. Never use administrator credentials for routine AI operations. Confirm database, role and intended event every time.
- Require explicit approval to connect. Investigation and planning use read-only transactions. Inspect application logic, schema, relationships and invariants first. Present affected records by safe scope, expected counts, recovery plan and cache/restart implications. Investigation never authorizes mutation.
- Require explicit approval for the specific changes and a verified backup before significant mutations. Use parameterized queries in a transaction, validate before commit, roll back on unexpected rows or counts and verify again after commit. Preserve participant and QR IDs, credentials, memberships, scores and history unless specifically authorized.
- No destructive migrations, resets, unrestricted deletes, DROP, TRUNCATE or database-wide seeds via operations. Never edit deployed code directly. No automatic deployments. Obtain separate authorization for commits, pushes, deployment, infrastructure changes and service restarts.

## Maintain continuity

After meaningful work update dated status and handoff with evidence, remaining risks and next objective. Update only affected guides for architecture, schema/invariants, event workflows, deployment, operations, decisions or permanent instructions. Keep private changes private. End substantial work with a sanitized shareable summary. Files do not synchronize assistant memory.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
