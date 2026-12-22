CREATE TABLE `recipe_translations` (
	`recipe_id` text NOT NULL,
	`language` text NOT NULL,
	`title` text,
	`texts` text NOT NULL,
	`from_ai` integer DEFAULT false NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`recipe_id`, `language`),
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `ingredients` ADD `ai_names` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `recipes` ADD `good_to_know` text;--> statement-breakpoint
ALTER TABLE `terms` ADD `ai_names` text DEFAULT '[]' NOT NULL;