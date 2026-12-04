CREATE TABLE `dishes` (
	`id` text PRIMARY KEY NOT NULL,
	`names` text NOT NULL,
	`aliases` text DEFAULT '[]' NOT NULL,
	`cuisine` text,
	`course` text,
	`place_id` text,
	`theme_ids` text DEFAULT '[]' NOT NULL,
	`difficulty` text,
	`prep_min` integer,
	`cook_min` integer,
	`key_ingredient_ids` text DEFAULT '[]' NOT NULL,
	`wikidata_id` text,
	`is_seeded` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE set null
);
