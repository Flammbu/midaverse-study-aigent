CREATE TABLE `study_assistant_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerUserId` int NOT NULL,
	`bookId` varchar(100) NOT NULL,
	`grade` int NOT NULL,
	`subject` varchar(80) NOT NULL,
	`role` enum('user','assistant') NOT NULL,
	`content` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `study_assistant_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `study_assistant_messages` ADD CONSTRAINT `study_assistant_messages_ownerUserId_users_id_fk` FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `study_assistant_owner_book_id_idx` ON `study_assistant_messages` (`ownerUserId`,`bookId`,`id`);