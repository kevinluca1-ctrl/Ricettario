CREATE TABLE `app_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `diet_definitions` (
	`id` text PRIMARY KEY NOT NULL,
	`names` text NOT NULL,
	`type` text NOT NULL,
	`excluded_flags` text DEFAULT '[]' NOT NULL,
	`thresholds` text DEFAULT '{}' NOT NULL,
	`description_i18n` text
);
--> statement-breakpoint
CREATE TABLE `dish_families` (
	`id` text PRIMARY KEY NOT NULL,
	`canonical_label` text NOT NULL,
	`description_i18n` text,
	`origin_status` text DEFAULT 'unknown' NOT NULL,
	`origin_notes_i18n` text
);
--> statement-breakpoint
CREATE TABLE `dish_family_members` (
	`id` text PRIMARY KEY NOT NULL,
	`dish_family_id` text NOT NULL,
	`local_name` text NOT NULL,
	`language` text,
	`place_id` text,
	`recipe_id` text,
	`key_differences_i18n` text DEFAULT '[]' NOT NULL,
	`sources` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`dish_family_id`) REFERENCES `dish_families`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `ingredient_nutrition` (
	`ingredient_id` text PRIMARY KEY NOT NULL,
	`kcal` real,
	`protein_g` real,
	`fat_g` real,
	`sat_fat_g` real,
	`carbs_g` real,
	`sugar_g` real,
	`fiber_g` real,
	`salt_g` real,
	`source` text,
	`source_version` text,
	`is_user_override` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `ingredients` (
	`id` text PRIMARY KEY NOT NULL,
	`names` text NOT NULL,
	`synonyms` text DEFAULT '{}' NOT NULL,
	`category` text NOT NULL,
	`default_unit` text,
	`density_g_per_ml` real,
	`avg_unit_weight_g` real,
	`shelf_life_days_default` integer,
	`barcode_links` text DEFAULT '[]' NOT NULL,
	`diet_flags` text DEFAULT '[]' NOT NULL,
	`allergens` text DEFAULT '[]' NOT NULL,
	`is_seeded` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `origin_claims` (
	`id` text PRIMARY KEY NOT NULL,
	`dish_family_id` text,
	`recipe_id` text,
	`place_id` text NOT NULL,
	`claim_note_i18n` text,
	`sources` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`dish_family_id`) REFERENCES `dish_families`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`uri_local` text NOT NULL,
	`uri_remote` text,
	`width` integer,
	`height` integer,
	`order_index` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `photos_owner_idx` ON `photos` (`owner_type`,`owner_id`);--> statement-breakpoint
CREATE TABLE `places` (
	`id` text PRIMARY KEY NOT NULL,
	`parent_id` text,
	`level` text NOT NULL,
	`names` text NOT NULL,
	`iso_code` text,
	`lat` real,
	`lng` real,
	`description_i18n` text,
	`is_seeded` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`parent_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `places_parent_idx` ON `places` (`parent_id`);--> statement-breakpoint
CREATE TABLE `recipe_diets` (
	`recipe_id` text NOT NULL,
	`diet_id` text NOT NULL,
	`status` text NOT NULL,
	`reasons` text DEFAULT '[]' NOT NULL,
	`user_override` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`recipe_id`, `diet_id`),
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`diet_id`) REFERENCES `diet_definitions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `recipe_ingredients` (
	`id` text PRIMARY KEY NOT NULL,
	`recipe_id` text NOT NULL,
	`ingredient_id` text,
	`raw_text` text NOT NULL,
	`quantity` real,
	`unit` text,
	`preparation` text,
	`group_label` text,
	`optional` integer DEFAULT false NOT NULL,
	`order_index` integer NOT NULL,
	`scaling_rule` text DEFAULT 'linear' NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ingredient_id`) REFERENCES `ingredients`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `recipe_ingredients_recipe_idx` ON `recipe_ingredients` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipe_nutrition` (
	`recipe_id` text PRIMARY KEY NOT NULL,
	`per_portion` text NOT NULL,
	`per_recipe` text NOT NULL,
	`completeness` real NOT NULL,
	`computed_at` integer NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `recipe_origins` (
	`recipe_id` text NOT NULL,
	`place_id` text NOT NULL,
	`role` text DEFAULT 'primary' NOT NULL,
	`confidence` real,
	`confirmed` integer DEFAULT true NOT NULL,
	PRIMARY KEY(`recipe_id`, `place_id`),
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recipe_origins_place_idx` ON `recipe_origins` (`place_id`);--> statement-breakpoint
CREATE TABLE `recipe_steps` (
	`id` text PRIMARY KEY NOT NULL,
	`recipe_id` text NOT NULL,
	`order_index` integer NOT NULL,
	`text` text NOT NULL,
	`temperature_c` real,
	`duration_sec` integer,
	`heat_level` text,
	`ingredient_refs` text DEFAULT '[]' NOT NULL,
	`science_note` text,
	`timer` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recipe_steps_recipe_idx` ON `recipe_steps` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `recipe_themes` (
	`recipe_id` text NOT NULL,
	`theme_id` text NOT NULL,
	PRIMARY KEY(`recipe_id`, `theme_id`),
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`theme_id`) REFERENCES `themes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recipe_themes_theme_idx` ON `recipe_themes` (`theme_id`);--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text,
	`language_original` text,
	`servings_base` real DEFAULT 4 NOT NULL,
	`yield_note` text,
	`cuisine` text,
	`course` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`difficulty` text,
	`prep_min` integer,
	`cook_min` integer,
	`rest_min` integer,
	`source_type` text DEFAULT 'manual' NOT NULL,
	`source_ref` text,
	`source_attribution` text,
	`cover_photo_id` text,
	`is_favorite` integer DEFAULT false NOT NULL,
	`rating` integer,
	`notes` text,
	`version` integer DEFAULT 1 NOT NULL,
	`parent_recipe_id` text,
	`variant_type` text,
	`target_diet_id` text,
	`variant_summary` text,
	`dish_local_name` text,
	`dish_family_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`parent_recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`target_diet_id`) REFERENCES `diet_definitions`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`dish_family_id`) REFERENCES `dish_families`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `recipes_parent_idx` ON `recipes` (`parent_recipe_id`);--> statement-breakpoint
CREATE TABLE `themes` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`names` text NOT NULL,
	`description_i18n` text,
	`period` text,
	`months` text,
	`place_id` text,
	`is_seeded` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE set null
);
