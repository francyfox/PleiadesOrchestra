ALTER TABLE `channels` ADD `expires_at` integer;--> statement-breakpoint
ALTER TABLE `channels` ADD `spend_limits` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `llm_calls` ADD `cost_nano` integer DEFAULT 0 NOT NULL;