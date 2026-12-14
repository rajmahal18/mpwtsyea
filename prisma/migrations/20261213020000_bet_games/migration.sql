CREATE TABLE "BetGame" (
 id TEXT PRIMARY KEY, "eventId" TEXT NOT NULL REFERENCES "Event"(id) ON UPDATE CASCADE,
 "currentFor" TEXT UNIQUE CHECK ("currentFor" = "eventId"), revision INTEGER NOT NULL DEFAULT 1,
 deadline TIMESTAMP(3), data JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "BetGame_eventId_createdAt_idx" ON "BetGame" ("eventId","createdAt");
CREATE TABLE "BetLedger" (
 "gameId" TEXT NOT NULL REFERENCES "BetGame"(id) ON UPDATE CASCADE,
 "teamId" TEXT NOT NULL, revision INTEGER NOT NULL, seq INTEGER NOT NULL, attempt INTEGER NOT NULL,
 kind TEXT NOT NULL, amount BIGINT NOT NULL, reserved BIGINT NOT NULL,
 balance BIGINT NOT NULL CHECK(balance>=0), held BIGINT NOT NULL CHECK(held>=0 AND held<=balance),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("gameId",revision,seq)
);
CREATE INDEX "BetLedger_gameId_teamId_idx" ON "BetLedger" ("gameId","teamId");
CREATE TABLE "BetAttempt" (
 "gameId" TEXT NOT NULL REFERENCES "BetGame"(id) ON UPDATE CASCADE,
 attempt INTEGER NOT NULL, "memberId" TEXT NOT NULL, response JSONB NOT NULL, score INTEGER NOT NULL,
 passed BOOLEAN NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("gameId",attempt,"memberId")
);
CREATE TABLE "BetRecord" (
 "gameId" TEXT NOT NULL REFERENCES "BetGame"(id) ON UPDATE CASCADE,
 revision INTEGER NOT NULL, attempt INTEGER NOT NULL, action TEXT NOT NULL, snapshot JSONB NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("gameId",revision)
);
