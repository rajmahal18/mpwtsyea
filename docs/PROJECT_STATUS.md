# Project status · 2026-12-12

| Evidence | Last known result |
| --- | --- |
| Local inspection | main at bb46a70, app 0.10.0, Next.js 16.5.1, React 19.2.9, Prisma 7.10.1, Node 24.x target. 41 migration files. |
| Previous remediation | Event mode prop typing fixed, organizer profile externalized, lockfile patched. Scoped effect override remains under review for future Prisma upgrades. |
| Prior validation | 146 unit tests passed, typecheck and build passed, both npm audits clean. Local isolated integration and final challenge suites passed. Historical evidence only. |
| Operator report | Supervised deployment of bb46a70 and initial provisioning confirmed on this date. All 41 migrations applied. Service and login checks passed then. Current live state and public availability unverified. |
| Facilitator account QR · local only | Organizers can open individual facilitator profiles from Event staff and Field facilitators, preview the sign-in QR and download PNG/SVG. No bulk changes. Typecheck, 146 unit tests, production build, both audits (zero findings), isolated integration and account QR suites passed. Chrome at 360 and 1280 px confirmed both entry points, previews and downloads. No production verification or rollout. |

## Open work

- Selected returning facilitators registered 2026-12-12. Memberships verified after commit. Assignment and login acceptance remain pending. Participant QR and printed ID verification remain the operator's immediate field priority.
- Confirm official mechanics, station setup and facilitator access. Initial demo settings carry no official approval.
- Resolve email delivery, fallback authentication, public history privacy review, host advisory review, fresh backups and tested recovery.
- Production authentication, real-device browser acceptance, concurrent load testing and public launch remain pending. Recheck dependencies before release.

See [handoff](HANDOFF.md) and [decisions](DECISIONS.md). Keep live evidence and operational details private.
