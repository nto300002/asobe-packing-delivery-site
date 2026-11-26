CREATE TABLE `balances` (
	`number` integer PRIMARY KEY NOT NULL,
	`card_work` integer DEFAULT 0 NOT NULL,
	`candy_ready` integer DEFAULT 0 NOT NULL,
	`candy_work` integer DEFAULT 0 NOT NULL,
	`stock` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`number`) REFERENCES `variants`(`number`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`delivery_date` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `delivery_lines` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`delivery_id` text NOT NULL,
	`number` integer NOT NULL,
	`quantity` integer NOT NULL,
	FOREIGN KEY (`delivery_id`) REFERENCES `deliveries`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`number`) REFERENCES `variants`(`number`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `variants` (
	`number` integer PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT '' NOT NULL
);
