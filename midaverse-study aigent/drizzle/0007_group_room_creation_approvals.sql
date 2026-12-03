CREATE TABLE `chat_room_creation_requests` (
	`id` varchar(36) NOT NULL,
	`requesterUserId` int NOT NULL,
	`grade` int NOT NULL,
	`name` varchar(80) NOT NULL,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`createdRoomId` varchar(36),
	`reviewedByUserId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`reviewedAt` timestamp,
	CONSTRAINT `chat_room_creation_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `chat_room_creation_requests` ADD CONSTRAINT `chat_room_creation_requests_requesterUserId_users_id_fk` FOREIGN KEY (`requesterUserId`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chat_room_creation_requests` ADD CONSTRAINT `chat_room_creation_requests_reviewedByUserId_users_id_fk` FOREIGN KEY (`reviewedByUserId`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `chat_room_creation_requests_status_created_idx` ON `chat_room_creation_requests` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `chat_room_creation_requests_requester_status_idx` ON `chat_room_creation_requests` (`requesterUserId`,`status`);