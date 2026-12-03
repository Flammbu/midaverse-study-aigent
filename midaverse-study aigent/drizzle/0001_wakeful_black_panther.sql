CREATE TABLE `study_files` (
	`id` varchar(36) NOT NULL,
	`ownerUserId` int NOT NULL,
	`fileName` varchar(200) NOT NULL,
	`contentType` varchar(64) NOT NULL,
	`storageKey` varchar(512) NOT NULL,
	`sizeBytes` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`hiddenAt` timestamp,
	CONSTRAINT `study_files_id` PRIMARY KEY(`id`),
	CONSTRAINT `study_files_storageKey_unique` UNIQUE(`storageKey`)
);
--> statement-breakpoint
ALTER TABLE `study_files` ADD CONSTRAINT `study_files_ownerUserId_users_id_fk` FOREIGN KEY (`ownerUserId`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `study_files_owner_created_idx` ON `study_files` (`ownerUserId`,`createdAt`);