# Session handoff · 2026-12-12

Spy Chase coordinates the MPW Technical Services YEA 2026 physical event. Code baseline main / bb46a70 / 0.10.0. Local changes add organizer-only individual facilitator profiles and account QR previews and downloads through the existing roster, staff, dossier and QR routes. Participant dossier and bulk flows remain separate. Run `node tests/account-qr-integration.mjs` after building for the isolated regression suite.

The operator last confirmed deployment, migrations and initial demo provisioning on December 12. No live verification this session. Official event setup and launch remain pending.

Read [AGENTS](../AGENTS.md), [status](PROJECT_STATUS.md), [architecture](ARCHITECTURE.md), [database](DATABASE.md), [event operations](EVENT_OPERATIONS.md) and [operations](PRODUCTION_OPS.md). Check current Git state. Private runbooks are available separately.

**Next action** — review the locally validated facilitator QR changes and obtain separate release approval. After authorized rollout, confirm the production HTTPS origin and scan a sample printed ID through sign-in. Do not repeat the facilitator import. Station assignments await organizer decisions. Preserve existing identifiers.

Pending decisions include official rules, email delivery, fallback authentication, privacy and recovery readiness. No production access, writes, seeding, infrastructure work, restart, commit, push or deployment authorized. Share only this sanitized context.
