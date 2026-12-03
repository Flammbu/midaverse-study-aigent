CREATE TABLE `student_activity_completions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`grade` int NOT NULL,
	`activityId` varchar(80) NOT NULL,
	`points` int NOT NULL DEFAULT 10,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `student_activity_completions_id` PRIMARY KEY(`id`),
	CONSTRAINT `student_activity_user_grade_activity_uidx` UNIQUE(`userId`,`grade`,`activityId`)
);
--> statement-breakpoint
ALTER TABLE `student_activity_completions` ADD CONSTRAINT `student_activity_completions_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `student_activity_grade_points_idx` ON `student_activity_completions` (`grade`,`points`,`userId`);