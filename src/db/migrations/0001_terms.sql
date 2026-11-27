CREATE TABLE `terms` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`group` text,
	`names` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_seeded` integer DEFAULT false NOT NULL,
	`is_hidden` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `terms_kind_idx` ON `terms` (`kind`);