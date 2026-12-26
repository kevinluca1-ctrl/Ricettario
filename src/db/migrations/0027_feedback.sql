CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`said` text NOT NULL,
	`page` text,
	`status` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`payload` text DEFAULT '' NOT NULL,
	`issue` integer,
	`version` text,
	`told` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
