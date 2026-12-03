ALTER TABLE `chat_room_messages` ADD KEY `chat_room_messages_created_idx` (`createdAt`);
--> statement-breakpoint
ALTER TABLE `direct_messages` ADD KEY `direct_messages_created_idx` (`createdAt`);
