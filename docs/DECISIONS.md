# Decision log

Recorded 2026-12-12. The operator confirmed the deployment choices. The rationale below describes their practical consequences. Private implementation details and evidence stay in the operator record.

| Adopted decision | Why it matters |
| --- | --- |
| Separate hosted development and self-managed production PostgreSQL | Keeps development independent and production persistence under operator control. Backup and recovery belong to operations. |
| Supervised virtual server deployment | Gives the operator control over release timing, application resources and rollout checks. |
| HTTPS reverse proxy and managed application service | Centralizes TLS and request forwarding and provides startup, restart and log management. |
| Encrypted tunnel and separate operator database role | Avoids exposing a database listener and separates maintenance privileges from runtime access. Broad write privileges still require review. |
| Local commits and supervised fast-forward releases | Keeps production changes reviewable and reproducible. No automatic rollout. |
| Stable participant identifiers | Preserves printed account links across releases. Authentication remains independent of QR possession. |

Proposals pending review include tighter runtime privileges and stronger recovery assurance. Record adoption date, evidence, impact and superseded decisions here when approved. See [status](PROJECT_STATUS.md).
