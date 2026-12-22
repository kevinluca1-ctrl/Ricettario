CREATE TABLE `homes` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `storage_places` (
	`id` text PRIMARY KEY NOT NULL,
	`home_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text,
	`spot` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`home_id`) REFERENCES `homes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `storage_places_home_idx` ON `storage_places` (`home_id`);--> statement-breakpoint
ALTER TABLE `inventory_items` ADD `place_id` text REFERENCES storage_places(id);--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `home_id` text REFERENCES homes(id);