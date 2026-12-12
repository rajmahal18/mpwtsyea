-- Track when a recipient has opened a private inbox message.
-- Existing messages are treated as already seen so this migration does not
-- generate a burst of false unread notifications for historical events.
ALTER TABLE "InboxMessage" ADD COLUMN "readAt" TIMESTAMP(3);
UPDATE "InboxMessage" SET "readAt" = "createdAt" WHERE "isTest" = false;
CREATE INDEX "InboxMessage_eventId_recipientId_readAt_idx"
  ON "InboxMessage"("eventId", "recipientId", "readAt");
