CREATE TABLE `inventory_items` (
	`id` text PRIMARY KEY NOT NULL,
	`ingredient_id` text,
	`name` text NOT NULL,
	`quantity` real,
	`unit` text,
	`location` text DEFAULT 'pantry' NOT NULL,
	`expires_on` text,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `inventory_items_ingredient_idx` ON `inventory_items` (`ingredient_id`);--> statement-breakpoint
CREATE TABLE `shopping_items` (
	`id` text PRIMARY KEY NOT NULL,
	`ingredient_id` text,
	`name` text NOT NULL,
	`quantity` real,
	`unit` text,
	`checked` integer DEFAULT false NOT NULL,
	`recipe_ids` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `shopping_items_ingredient_idx` ON `shopping_items` (`ingredient_id`);