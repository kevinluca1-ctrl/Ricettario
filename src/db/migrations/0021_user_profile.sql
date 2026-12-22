CREATE TABLE `top_recipes` (
	`recipe_id` text PRIMARY KEY NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`added_at` integer NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_profile` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`about` text DEFAULT '' NOT NULL,
	`home_country` text,
	`origin_country` text,
	`origin_place_id` text,
	`languages` text DEFAULT '[]' NOT NULL,
	`cuisines` text DEFAULT '[]' NOT NULL,
	`level` text,
	`name_on_pdf` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`origin_place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE set null
);
