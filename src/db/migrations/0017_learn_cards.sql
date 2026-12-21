CREATE TABLE `learn_cards` (
	`id` text PRIMARY KEY NOT NULL,
	`text` text NOT NULL,
	`sources` text DEFAULT '' NOT NULL,
	`reviewed` integer DEFAULT false NOT NULL,
	`from_ai` integer DEFAULT true NOT NULL,
	`updated_at` integer NOT NULL
);
