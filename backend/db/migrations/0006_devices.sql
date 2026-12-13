-- RideLog Device: paired handlebar units that upload rides with a bearer token. Only token hashes are stored.
CREATE TABLE IF NOT EXISTS "device" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text DEFAULT 'RideLog Device' NOT NULL,
	"token_hash" text NOT NULL,
	"firmware" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone,
	CONSTRAINT "device_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "device_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "device_user_idx" ON "device" USING btree ("user_id");--> statement-breakpoint
-- Pairing codes: one live 6-digit code per rider for 10 minutes, stored as a hash and deleted when used.
CREATE TABLE IF NOT EXISTS "device_pair_code" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "device_pair_code_user_id_unique" UNIQUE("user_id"),
	CONSTRAINT "device_pair_code_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action
);
