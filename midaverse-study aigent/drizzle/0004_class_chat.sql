CREATE TABLE `chat_rooms` (
  `id` varchar(36) NOT NULL,
  `ownerUserId` int NOT NULL,
  `grade` int NOT NULL,
  `name` varchar(80) NOT NULL,
  `imageKey` varchar(512),
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `chat_rooms_grade_updated_idx` (`grade`, `updatedAt`),
  CONSTRAINT `chat_rooms_owner_fk` FOREIGN KEY (`ownerUserId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE TABLE `chat_room_creation_quota` (
  `scopeKey` varchar(64) NOT NULL,
  `roomCount` int unsigned NOT NULL DEFAULT 0,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`scopeKey`)
);
--> statement-breakpoint
CREATE TABLE `chat_room_members` (
  `roomId` varchar(36) NOT NULL,
  `userId` int NOT NULL,
  `role` enum('owner','moderator','member') NOT NULL DEFAULT 'member',
  `joinedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`roomId`, `userId`),
  KEY `chat_room_members_user_room_idx` (`userId`, `roomId`),
  KEY `chat_room_members_room_role_idx` (`roomId`, `role`),
  CONSTRAINT `chat_room_members_room_fk` FOREIGN KEY (`roomId`) REFERENCES `chat_rooms` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `chat_room_members_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE TABLE `chat_room_messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `roomId` varchar(36) NOT NULL,
  `authorUserId` int NOT NULL,
  `body` varchar(1500) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `chat_room_messages_room_id_idx` (`roomId`, `id`),
  KEY `chat_room_messages_author_created_idx` (`authorUserId`, `createdAt`),
  CONSTRAINT `chat_room_messages_room_fk` FOREIGN KEY (`roomId`) REFERENCES `chat_rooms` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `chat_room_messages_author_fk` FOREIGN KEY (`authorUserId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE TABLE `chat_name_reservations` (
  `userId` int NOT NULL,
  `nickname` varchar(96) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`userId`),
  UNIQUE KEY `chat_name_reservations_nickname_uq` (`nickname`),
  CONSTRAINT `chat_name_reservations_user_fk` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
);
--> statement-breakpoint
INSERT INTO `chat_name_reservations` (`userId`, `nickname`)
SELECT `id`, '꧁༒♛ 𝐌𝐛𝐫𝐒𝟏_𝟎𝐞𝐫 ♛༒꧂' FROM `users` WHERE LOWER(`username`) = 'mbrs1_0er'
ON DUPLICATE KEY UPDATE `nickname` = VALUES(`nickname`);
--> statement-breakpoint
INSERT INTO `chat_name_reservations` (`userId`, `nickname`)
SELECT `id`, '꧁༒♛ 𝐚𝐥𝐢 ♛༒꧂' FROM `users` WHERE LOWER(`username`) = 'ali'
ON DUPLICATE KEY UPDATE `nickname` = VALUES(`nickname`);
--> statement-breakpoint
CREATE TABLE `direct_conversations` (
  `id` varchar(36) NOT NULL,
  `pairKey` varchar(64) NOT NULL,
  `participantAId` int NOT NULL,
  `participantBId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `direct_conversations_pair_key_uq` (`pairKey`),
  KEY `direct_conversations_a_created_idx` (`participantAId`, `createdAt`),
  KEY `direct_conversations_b_created_idx` (`participantBId`, `createdAt`),
  CONSTRAINT `direct_conversations_a_fk` FOREIGN KEY (`participantAId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `direct_conversations_b_fk` FOREIGN KEY (`participantBId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
);
--> statement-breakpoint
CREATE TABLE `direct_messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `conversationId` varchar(36) NOT NULL,
  `authorUserId` int NOT NULL,
  `body` varchar(1500) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `direct_messages_conversation_id_idx` (`conversationId`, `id`),
  KEY `direct_messages_author_created_idx` (`authorUserId`, `createdAt`),
  CONSTRAINT `direct_messages_conversation_fk` FOREIGN KEY (`conversationId`) REFERENCES `direct_conversations` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `direct_messages_author_fk` FOREIGN KEY (`authorUserId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE NO ACTION
);
