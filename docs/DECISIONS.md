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

## 2026-12-13 Mind Games

MIND is a specific event mode using existing organizer and participant permissions. The starting roster is frozen. Compare squad survivor counts from the last finalized round back to the first. Equal histories receive competition ranks. Squad IDs only stabilize display order within a tie. A wipeout ends the game immediately and the same comparison still determines first place. One current game per event avoids rehearsal and official overlap. Reconciliation on reads and deadline checks on writes avoid background scheduler and proxy changes. Undo stops at the next prepared round.

## 2026-12-13 - Configurable multiplayer modes

Keep configurable rules typed by game. Use revision-based HTTP polling, PostgreSQL event locks and independent session histories. Keep the default absolute Mind ranking and require explicit selection of percentage ranking. Use whole virtual coins with exact fixed-point arithmetic. Keep event-wide scoring separate. See [game modes](../GAME_MODES.md).
