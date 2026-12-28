CREATE TABLE `push_subscription` (
	`endpoint` text PRIMARY KEY NOT NULL,
	`owner_email` text NOT NULL,
	`session_id` text,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`language` text NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `session`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `payer_group` ADD `went_at` integer;--> statement-breakpoint
ALTER TABLE `payer_group` ADD `said_paid` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `payer_group` ADD `told` integer DEFAULT false NOT NULL;