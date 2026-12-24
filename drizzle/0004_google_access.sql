CREATE TABLE `approved_google_accounts` (
	`email` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE `google_device_oauth_states` ADD `expected_email` text;