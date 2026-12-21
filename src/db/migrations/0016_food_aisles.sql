CREATE TABLE `food_aisles` (
	`id` text PRIMARY KEY NOT NULL,
	`store_id` text,
	`ingredient_id` text NOT NULL,
	`aisle` text NOT NULL,
	FOREIGN KEY (`store_id`) REFERENCES `stores`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE cascade
);
