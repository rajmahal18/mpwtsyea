ALTER TABLE "EventMembership" ADD COLUMN "gameplayExclusions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
