ALTER TABLE `photos` ADD `source` text DEFAULT 'own' NOT NULL;--> statement-breakpoint
ALTER TABLE `photos` ADD `license` text;--> statement-breakpoint
ALTER TABLE `photos` ADD `license_url` text;--> statement-breakpoint
ALTER TABLE `photos` ADD `author` text;--> statement-breakpoint
ALTER TABLE `photos` ADD `source_url` text;