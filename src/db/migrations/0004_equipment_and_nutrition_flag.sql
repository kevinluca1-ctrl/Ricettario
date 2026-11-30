ALTER TABLE `recipe_ingredients` ADD `include_in_nutrition` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `recipes` ADD `appliances` text DEFAULT '[]' NOT NULL;