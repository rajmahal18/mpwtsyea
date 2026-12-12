ALTER TABLE "Event" ADD COLUMN "universalFinalTerminal" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "FinalTerminalGrant" (
 "eventId" TEXT NOT NULL, "sessionId" TEXT NOT NULL, "runRevision" INTEGER NOT NULL,
 "approvedBy" TEXT NOT NULL, "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "lastAttemptAt" TIMESTAMP(3),
 CONSTRAINT "FinalTerminalGrant_pkey" PRIMARY KEY ("eventId","sessionId","runRevision"),
 CONSTRAINT "FinalTerminalGrant_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "FinalTerminalGrant_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "FinalTerminalGrant_sessionId_idx" ON "FinalTerminalGrant"("sessionId");
UPDATE "Event" SET "universalFinalTerminal"=true WHERE slug='tech-services-yea-2026' AND NOT EXISTS (SELECT 1 FROM "FinalChallenge" c WHERE c."eventId"="Event".id AND c."startedAt" IS NOT NULL);
