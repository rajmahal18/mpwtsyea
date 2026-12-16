CREATE TABLE "SplitDecision" (
 "eventId" TEXT NOT NULL PRIMARY KEY, "bank" JSONB NOT NULL,
 "released" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], "tied" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], "currentId" TEXT,
 CONSTRAINT "SplitDecision_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "SplitSet" (
 "id" TEXT NOT NULL PRIMARY KEY, "eventId" TEXT NOT NULL, "number" INTEGER NOT NULL,
 "phase" TEXT NOT NULL DEFAULT 'LOBBY', "startsAt" TIMESTAMP(3), "teamIds" TEXT[] NOT NULL, "result" JSONB,
 CONSTRAINT "SplitSet_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "SplitDecision"("eventId") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SplitSet_eventId_number_key" ON "SplitSet"("eventId","number");
CREATE TABLE "SplitPlayer" (
 "setId" TEXT NOT NULL, "memberId" TEXT NOT NULL, "teamId" TEXT NOT NULL, "questions" JSONB NOT NULL,
 "ready" BOOLEAN NOT NULL DEFAULT false, "answers" JSONB NOT NULL DEFAULT '{}', "correct" INTEGER NOT NULL DEFAULT 0,
 "answered" INTEGER NOT NULL DEFAULT 0, "late" INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY ("setId","memberId"), CONSTRAINT "SplitPlayer_setId_fkey" FOREIGN KEY ("setId") REFERENCES "SplitSet"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "SplitPlayer_memberId_idx" ON "SplitPlayer"("memberId");
CREATE INDEX "SplitPlayer_setId_teamId_idx" ON "SplitPlayer"("setId","teamId");
