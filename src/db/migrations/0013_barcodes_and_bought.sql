CREATE TABLE `barcode_products` (
	`gtin` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`ingredient_id` text,
	`pack_quantity` real,
	`pack_unit` text,
	`source` text DEFAULT 'user' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
ALTER TABLE `inventory_items` ADD `price_cents` integer;--> statement-breakpoint
ALTER TABLE `inventory_items` ADD `store_id` text REFERENCES stores(id);--> statement-breakpoint
ALTER TABLE `inventory_items` ADD `barcode` text;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `bought_quantity` real;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `bought_unit` text;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `price_cents` integer;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `store_id` text REFERENCES stores(id);--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `barcode` text;