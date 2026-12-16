ALTER TABLE "Event" ADD COLUMN "commsEnabled" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "commsFacilitatorIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE TABLE "CommsMessage" (
 "id" TEXT NOT NULL PRIMARY KEY,
 "eventId" TEXT NOT NULL,
 "teamId" TEXT NOT NULL,
 "senderId" TEXT NOT NULL,
 "senderName" TEXT NOT NULL,
 "senderRole" "Role" NOT NULL,
 "text" TEXT,
 "audio" BYTEA,
 "mime" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "CommsMessage_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "CommsMessage_eventId_teamId_fkey" FOREIGN KEY ("eventId","teamId") REFERENCES "Team"("eventId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "CommsMessage_eventId_senderId_fkey" FOREIGN KEY ("eventId","senderId") REFERENCES "EventMembership"("eventId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "CommsMessage_payload_check" CHECK (("text" IS NOT NULL AND char_length("text") BETWEEN 1 AND 1000 AND "audio" IS NULL AND "mime" IS NULL) OR ("text" IS NULL AND "audio" IS NOT NULL AND octet_length("audio") BETWEEN 1 AND 524288 AND "mime" IS NOT NULL AND "mime" IN ('audio/webm','audio/mp4','audio/ogg')))
);
CREATE INDEX "CommsMessage_eventId_teamId_createdAt_id_idx" ON "CommsMessage"("eventId","teamId","createdAt","id");
CREATE INDEX "CommsMessage_senderId_createdAt_idx" ON "CommsMessage"("senderId","createdAt");
