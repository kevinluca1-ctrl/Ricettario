CREATE TABLE `ingredient_spellings` (
	`key` text PRIMARY KEY NOT NULL,
	`ingredient_id` text NOT NULL,
	`learned_at` integer NOT NULL,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE cascade
);
