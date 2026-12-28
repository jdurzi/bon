CREATE TABLE `owner_setting` (
	`email` text PRIMARY KEY NOT NULL,
	`pay_url` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `receipt` ADD `owner_email` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `receipt` ADD `owner_name` text DEFAULT '' NOT NULL;