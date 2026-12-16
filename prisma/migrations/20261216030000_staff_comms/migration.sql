ALTER TABLE "Event" ADD COLUMN "staffCommsEnabled" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "StaffCommsMessage" (
 "id" TEXT PRIMARY KEY, "eventId" TEXT NOT NULL, "channel" TEXT NOT NULL,
 "senderId" TEXT NOT NULL, "recipientId" TEXT, "senderName" TEXT NOT NULL,
 "senderRole" "Role" NOT NULL, "text" TEXT, "audio" BYTEA, "mime" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("eventId","senderId") REFERENCES "EventMembership"("eventId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("eventId","recipientId") REFERENCES "EventMembership"("eventId","id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "StaffCommsMessage_channel_check" CHECK (("channel"='group' AND "recipientId" IS NULL) OR ("channel"<>'group' AND "recipientId" IS NOT NULL AND "recipientId"<>"senderId")),
 CONSTRAINT "StaffCommsMessage_payload_check" CHECK (("text" IS NOT NULL AND char_length("text") BETWEEN 1 AND 1000 AND "audio" IS NULL AND "mime" IS NULL) OR ("text" IS NULL AND "audio" IS NOT NULL AND octet_length("audio") BETWEEN 1 AND 524288 AND "mime" IS NOT NULL AND "mime" IN ('audio/webm','audio/mp4','audio/ogg')))
);
CREATE INDEX "StaffCommsMessage_eventId_channel_createdAt_id_idx" ON "StaffCommsMessage"("eventId","channel","createdAt","id");
CREATE INDEX "StaffCommsMessage_senderId_createdAt_idx" ON "StaffCommsMessage"("senderId","createdAt");
CREATE TABLE "StaffCommsRead" (
 "eventId" TEXT NOT NULL,"memberId" TEXT NOT NULL,"channel" TEXT NOT NULL,"readAt" TIMESTAMP(3) NOT NULL,"readId" TEXT NOT NULL,
 PRIMARY KEY ("eventId","memberId","channel"),
 FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 FOREIGN KEY ("eventId","memberId") REFERENCES "EventMembership"("eventId","id") ON DELETE CASCADE ON UPDATE CASCADE
);
