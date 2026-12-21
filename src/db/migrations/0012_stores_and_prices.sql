CREATE TABLE `price_records` (
	`id` text PRIMARY KEY NOT NULL,
	`ingredient_id` text,
	`name` text NOT NULL,
	`store_id` text,
	`price_cents` integer NOT NULL,
	`pack_quantity` real NOT NULL,
	`pack_unit` text NOT NULL,
	`recorded_at` integer NOT NULL,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `price_records_ingredient_idx` ON `price_records` (`ingredient_id`);--> statement-breakpoint
CREATE TABLE `stores` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'other' NOT NULL,
	`country` text,
	`is_hidden` integer DEFAULT false NOT NULL,
	`is_favorite` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_seeded` integer DEFAULT false NOT NULL
);
