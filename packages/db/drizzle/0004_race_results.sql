CREATE TABLE "race_log" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"log" jsonb NOT NULL,
	CONSTRAINT "race_log_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "run" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"race_id" text NOT NULL,
	"horse_id" text NOT NULL,
	"stable_id" text NOT NULL,
	"jockey_person" text NOT NULL,
	"date" date NOT NULL,
	"track_id" text NOT NULL,
	"course_id" text NOT NULL,
	"distance_f" double precision NOT NULL,
	"going" double precision NOT NULL,
	"surface" text NOT NULL,
	"class" integer NOT NULL,
	"race_type" text NOT NULL,
	"pattern_level" text,
	"position" integer NOT NULL,
	"runners" integer NOT NULL,
	"lengths_behind" double precision NOT NULL,
	"weight_lb" double precision NOT NULL,
	"phrase" text NOT NULL,
	"fatigue_added" double precision NOT NULL,
	"staff_note" text,
	CONSTRAINT "run_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
ALTER TABLE "race_log" ADD CONSTRAINT "race_log_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race_log" ADD CONSTRAINT "race_log_race_fk" FOREIGN KEY ("world_id","id") REFERENCES "public"."race"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_race_fk" FOREIGN KEY ("world_id","race_id") REFERENCES "public"."race"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "run" ADD CONSTRAINT "run_horse_fk" FOREIGN KEY ("world_id","horse_id") REFERENCES "public"."horse"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "run_world_horse_idx" ON "run" USING btree ("world_id","horse_id","date");--> statement-breakpoint
CREATE INDEX "run_world_race_idx" ON "run" USING btree ("world_id","race_id");--> statement-breakpoint
CREATE INDEX "run_world_stable_idx" ON "run" USING btree ("world_id","stable_id","date");