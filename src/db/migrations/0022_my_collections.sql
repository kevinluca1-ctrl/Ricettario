CREATE TABLE `my_collections` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`cuisines` text DEFAULT '[]' NOT NULL,
	`courses` text DEFAULT '[]' NOT NULL,
	`ingredient_ids` text DEFAULT '[]' NOT NULL,
	`max_minutes` integer,
	`diet_ids` text DEFAULT '[]' NOT NULL,
	`recipe_ids` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
