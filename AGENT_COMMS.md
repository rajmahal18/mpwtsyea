# Agent Comms v1 — candidate patch, not production-approved

Base: `c6c9df509aba303b15d7786d2ddbc9b38fa5b6ac`. No production connection, deployment or data mutation performed.

## Operation

In Live Operations → Agent Comms, HQ selects explicitly trusted facilitator accounts (each selected facilitator can see **all squad channels**), then opens Comms. Commanders see only their own squad. Other agents and non-authorized facilitators are denied. Manual opening is independent of game mode to support the physical final-station workflow. Close when the activity finishes. Closed channels remain readable by the organizer, not by squads or facilitators. Opening again reveals retained history. Do not use for private personnel information or secrets.

Text and push-to-record voice messages; no live voice calls. A recording is capped by the browser at approximately 30 seconds and by the server at 512 KiB, with WebM, MP4 and Ogg container-header checks. Duration is not decoded server-side. Microphone permission changes to same-origin only globally so recording can work after client-side navigation; browsers still require explicit user permission. Verify actual HTTPS policy, browser codec playback and any reverse-proxy policy. Voice stored in PostgreSQL; metadata polling every four seconds only when the page is visible. Up to 50 newest messages per read with older-message pagination. No durable unread badges, background push, or audio transcoding in v1.

## Validation gates

Offline container: 11 new policy/payload/range unit tests + 5 existing event-mode tests passed after isolated TypeScript transpilation; 14 changed TS/TSX files transpiled with no syntax errors. This is not a full semantic typecheck. Package registry DNS unavailable and dependency cache incomplete; Node 22 available, target Node 24. Full Prisma generation, semantic typecheck, existing test suite, production build, integration tests and browser/device checks are NOT verified. Private phase0 guides and installed Next.js documentation were absent. The integration test is provided for local execution only, on an isolated in-memory fixture.

From local repo with Node 24 and existing installed dependencies, after applying the patch:

```powershell
npm run db:generate
npm run typecheck
npm test
npm run build
node tests/comms-integration.mjs
```

Stop on any failure; do not deploy until all pass. Test a real mobile browser: HQ opens, grants staff, Commander receives text, sends and plays voice, another squad cannot access it, close denies sending and audio access, HQ can review history. Test both iOS and Android and check mobile horizontal overflow. Confirm the reverse proxy permits request bodies up to 710000 bytes and does not override microphone permission. Verify real load with the intended simultaneous users; polling has not been load-tested.

Migration `20261216020000_agent_comms` adds two Event columns and a new CommsMessage table; no existing scores/ledger data rewritten. Defaults disabled and no facilitators authorized. Take a verified production backup and obtain separate approval before migration/deployment. If the feature is unstable, close Comms from HQ; application rollback to pre-feature commit can leave the additive database objects intact. Never delete history as part of rollback. Event/team/membership deletion can cascade to messages; normal close does not erase them. Event-run reset currently retains comms history/settings; explicitly close first.

## Comms v4 — header and unread counts
The header shows an icon-only Chats action on narrow screens and an icon plus label on desktop. A count-only authenticated endpoint polls every 15 seconds while visible. The badge totals incoming unread messages across enabled, authorized squad and staff channels, excludes own messages, hides zero and caps the visible label at 99+. Squad read markers use the existing StaffCommsRead table with a disjoint `squad:<teamId>` channel namespace; no migration. Previously received squad messages count as unread until the conversation is opened. Staff read markers retain their original keys. The inbox remains separate.
