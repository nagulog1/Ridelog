-- Friends replace one-way follows: a request, then the other rider accepts. One row per pair of riders.
CREATE TABLE IF NOT EXISTS "friendship" (
	"requester_id" text NOT NULL,
	"addressee_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	CONSTRAINT "friendship_requester_id_addressee_id_pk" PRIMARY KEY("requester_id","addressee_id"),
	CONSTRAINT "friendship_requester_id_user_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "friendship_addressee_id_user_id_fk" FOREIGN KEY ("addressee_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "friendship_not_self" CHECK ("requester_id" <> "addressee_id"),
	CONSTRAINT "friendship_status_check" CHECK ("status" IN ('pending', 'accepted'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "friendship_addressee_idx" ON "friendship" USING btree ("addressee_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "friendship_pair_idx" ON "friendship" USING btree (least("requester_id", "addressee_id"), greatest("requester_id", "addressee_id"));--> statement-breakpoint
-- Riders who followed each other become friends.
INSERT INTO "friendship" ("requester_id", "addressee_id", "status", "created_at", "accepted_at")
SELECT a."follower_id", a."followee_id", 'accepted', least(a."created_at", b."created_at"), greatest(a."created_at", b."created_at")
FROM "follow" a JOIN "follow" b ON b."follower_id" = a."followee_id" AND b."followee_id" = a."follower_id"
WHERE a."follower_id" < a."followee_id"
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- A one-way follow becomes a friend request the other rider can accept or decline.
INSERT INTO "friendship" ("requester_id", "addressee_id", "status", "created_at")
SELECT a."follower_id", a."followee_id", 'pending', a."created_at" FROM "follow" a
WHERE NOT EXISTS (SELECT 1 FROM "follow" b WHERE b."follower_id" = a."followee_id" AND b."followee_id" = a."follower_id")
ON CONFLICT DO NOTHING;--> statement-breakpoint
-- The follow table stays (unused) so nothing is lost; a later migration can drop it.
-- Pinned places: a spot on the map with a caption. Private unless the rider shares it with friends.
CREATE TABLE IF NOT EXISTS "place" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"caption" text DEFAULT '' NOT NULL,
	"shared" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_user_idx" ON "place" USING btree ("user_id", "created_at");
