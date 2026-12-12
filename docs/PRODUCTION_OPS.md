# Production database operations

This is a public safety checklist. The connection and emergency procedures are in the ignored operator record `docs/private/OPERATIONS.md`. No live access is implied. Application releases follow [DEPLOY](../DEPLOY.md).

## Investigation

1. Obtain explicit permission for the target and purpose. Read [database invariants](DATABASE.md), current schema, migrations and affected services. Prefer supported application actions.
2. Establish the approved SSH tunnel. Explicitly load only PROD_DATABASE_URL from .env.production.ops into a dedicated client. Reject missing or mismatched settings. Never use the normal development environment, Prisma defaults, administrator credentials or a fallback endpoint.
3. Use one dedicated connection and a read-only transaction. Compare database, role and the intended event against the private record. Stop on any mismatch, missing target or ambiguous scope. The following statements are a template for a parameterized client. Bind the approved slug to $1. Keep identity results private.

```sql
BEGIN READ ONLY;
SELECT current_database(), current_user;
SELECT count(*) AS matching_events FROM "Event" WHERE slug = $1;
SELECT m.role, count(*) AS active_count
FROM "EventMembership" m JOIN "Event" e ON e.id = m."eventId"
WHERE e.slug = $1 AND m.active
GROUP BY m.role;
ROLLBACK;
```

4. Dry-run with SELECT projections and aggregate counts only. Compare expected existing, affected, unchanged and conflicting rows. Check dependencies, duplicates and audit requirements. Do not simulate writes on production. Rehearse on isolated synthetic data.
5. Close the client and tunnel when finished. Report sanitized counts and uncertainties.

## Mutation gate

Submit the precise scope and predicates, expected counts by table, before/after invariants, operator-approved recovery point, monitoring and possible cache or restart effects. Require explicit approval of that exact change. Reconfirm if scope, counts or timing changes.

- Verify a fresh backup and recovery readiness before significant changes. Preserve identifiers, credentials, memberships, scores and history. Never use this workflow for destructive migrations, resets, broad deletes, DROP, TRUNCATE or whole-database seeds.
- Recheck identity and event. Use parameterized statements on one connection inside a bounded transaction. Recheck or lock target rows, verify preconditions and compare actual affected sets and counts with the approved plan. Validate relationships and audit effects before commit.
- Roll back immediately on error, mismatch, unexpected rows or ambiguity. After commit verify through a new read-only transaction and the approved application view. If commit outcome is uncertain, investigate before retrying.
- On incident halt further changes and escalate privately. Recovery after commit needs separate approval. Record date, scope, counts, outcome and outstanding risks without identifiers or credentials.
