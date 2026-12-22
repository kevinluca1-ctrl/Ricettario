ALTER TABLE `inventory_items` ADD `kind` text DEFAULT 'food' NOT NULL;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `kind` text DEFAULT 'food' NOT NULL;