CREATE TABLE "MindGame" (
 "id" TEXT PRIMARY KEY, "eventId" TEXT NOT NULL REFERENCES "Event"(id) ON UPDATE CASCADE,
 "currentFor" TEXT UNIQUE CHECK ("currentFor" = "eventId"),
 "phase" TEXT NOT NULL, "revision" INTEGER NOT NULL DEFAULT 1,
 "attempt" INTEGER NOT NULL DEFAULT 0, "openedAt" TIMESTAMP(3), "deadline" TIMESTAMP(3),
 "remainingMs" INTEGER, "data" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK (("phase" = 'ANSWERING') = ("deadline" IS NOT NULL)),
 CHECK (("phase" = 'PAUSED') = ("remainingMs" IS NOT NULL))
);
CREATE INDEX "MindGame_eventId_createdAt_idx" ON "MindGame" ("eventId","createdAt");
CREATE TABLE "MindAnswer" (
 "id" TEXT PRIMARY KEY, "gameId" TEXT NOT NULL REFERENCES "MindGame"(id) ON UPDATE CASCADE,
 "attempt" INTEGER NOT NULL, "memberId" TEXT NOT NULL, "original" TEXT NOT NULL,
 "normalized" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT clock_timestamp(),
 UNIQUE ("gameId","attempt","memberId")
);
CREATE TABLE "MindRecord" (
 "gameId" TEXT NOT NULL REFERENCES "MindGame"(id) ON UPDATE CASCADE,
 "revision" INTEGER NOT NULL, "attempt" INTEGER NOT NULL, "action" TEXT NOT NULL,
 "snapshot" JSONB NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY ("gameId","revision")
);
