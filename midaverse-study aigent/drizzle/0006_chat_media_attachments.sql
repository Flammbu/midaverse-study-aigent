ALTER TABLE `chat_room_messages`
  ADD `attachmentKey` varchar(512),
  ADD `attachmentName` varchar(200),
  ADD `attachmentSize` int;
--> statement-breakpoint
ALTER TABLE `direct_messages`
  ADD `voiceKey` varchar(512),
  ADD `voiceMime` varchar(64),
  ADD `voiceSize` int,
  ADD `voiceDurationMs` int;
