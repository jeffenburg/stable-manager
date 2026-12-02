CREATE TABLE "message" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"stable_id" text NOT NULL,
	"date" date NOT NULL,
	"kind" text NOT NULL,
	"from_person" text,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"race_id" text,
	"horse_id" text,
	"actions" jsonb NOT NULL,
	"read_at" date,
	CONSTRAINT "message_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
ALTER TABLE "run" ADD COLUMN "fitness_change" double precision NOT NULL;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "message" ADD CONSTRAINT "message_stable_fk" FOREIGN KEY ("world_id","stable_id") REFERENCES "public"."stable"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "message_world_stable_idx" ON "message" USING btree ("world_id","stable_id","date");