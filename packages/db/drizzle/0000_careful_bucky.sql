CREATE TABLE "course" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"track_id" text NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"surface" text NOT NULL,
	"handedness" text NOT NULL,
	"distances_f" jsonb NOT NULL,
	"straight_length_f" double precision NOT NULL,
	"draw_bias" jsonb NOT NULL,
	CONSTRAINT "course_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "entry" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"race_id" text NOT NULL,
	"horse_id" text NOT NULL,
	"stable_id" text NOT NULL,
	"entered_at" date NOT NULL,
	"declared" boolean NOT NULL,
	"drawn" integer,
	"weight_lb" double precision,
	"jockey_person" text,
	"headgear" jsonb NOT NULL,
	"instructions" text,
	"withdrawn_reason" text,
	CONSTRAINT "entry_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "fixture" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"date" date NOT NULL,
	"track_id" text NOT NULL,
	"meeting_type" text NOT NULL,
	"going" double precision,
	"weather" jsonb NOT NULL,
	"abandoned" boolean NOT NULL,
	CONSTRAINT "fixture_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "horse" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"sex" text NOT NULL,
	"dob" date NOT NULL,
	"sire_text" text NOT NULL,
	"dam_text" text NOT NULL,
	"archetype" text NOT NULL,
	"stable_id" text,
	"owner_id" text NOT NULL,
	"true_attributes" jsonb NOT NULL,
	"perceived_attributes" jsonb NOT NULL,
	"state" jsonb NOT NULL,
	"running_style" text NOT NULL,
	"headgear" jsonb NOT NULL,
	"status" text NOT NULL,
	"value" double precision NOT NULL,
	CONSTRAINT "horse_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "person" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"role" text NOT NULL,
	"first_name" text NOT NULL,
	"last_name" text NOT NULL,
	"nationality" text NOT NULL,
	"dob" date NOT NULL,
	"reputation" double precision NOT NULL,
	"stable_id" text,
	"relationship_to_player" double precision NOT NULL,
	"contract" jsonb,
	"attributes" jsonb NOT NULL,
	"morale" double precision,
	"ambition" double precision,
	CONSTRAINT "person_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "race" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"fixture_id" text NOT NULL,
	"date" date NOT NULL,
	"race_template_id" text,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"race_type" text NOT NULL,
	"class" integer NOT NULL,
	"pattern_level" text,
	"track_id" text NOT NULL,
	"course_id" text NOT NULL,
	"distance_f" double precision NOT NULL,
	"prize_fund" double precision NOT NULL,
	"conditions" jsonb NOT NULL,
	"off_time" text NOT NULL,
	"entries_close_at" date NOT NULL,
	"decs_close_at" date NOT NULL,
	"status" text NOT NULL,
	CONSTRAINT "race_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "stable" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"trainer_person" text NOT NULL,
	"is_player" boolean NOT NULL,
	"yard" jsonb NOT NULL,
	"reputation" double precision NOT NULL,
	"integrity" double precision NOT NULL,
	"balance" double precision NOT NULL,
	"overdraft_limit" double precision NOT NULL,
	"box_count" integer NOT NULL,
	"facilities" jsonb NOT NULL,
	"fee_per_day" double precision NOT NULL,
	CONSTRAINT "stable_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "track" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"jurisdiction" text NOT NULL,
	"name" text NOT NULL,
	"location" jsonb NOT NULL,
	"nearest_hub" text NOT NULL,
	"handedness" text NOT NULL,
	"topography" jsonb NOT NULL,
	"going_model" jsonb NOT NULL,
	"prestige" integer NOT NULL,
	"facilities" jsonb NOT NULL,
	CONSTRAINT "track_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
CREATE TABLE "world" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"name" text NOT NULL,
	"seed" text NOT NULL,
	"current_date" date NOT NULL,
	"difficulty" jsonb NOT NULL,
	"player_stable_id" text,
	"jurisdictions" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_track_fk" FOREIGN KEY ("world_id","track_id") REFERENCES "public"."track"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry" ADD CONSTRAINT "entry_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry" ADD CONSTRAINT "entry_race_fk" FOREIGN KEY ("world_id","race_id") REFERENCES "public"."race"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry" ADD CONSTRAINT "entry_horse_fk" FOREIGN KEY ("world_id","horse_id") REFERENCES "public"."horse"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entry" ADD CONSTRAINT "entry_stable_fk" FOREIGN KEY ("world_id","stable_id") REFERENCES "public"."stable"("world_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_track_fk" FOREIGN KEY ("world_id","track_id") REFERENCES "public"."track"("world_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "horse" ADD CONSTRAINT "horse_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "horse" ADD CONSTRAINT "horse_stable_fk" FOREIGN KEY ("world_id","stable_id") REFERENCES "public"."stable"("world_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "horse" ADD CONSTRAINT "horse_owner_fk" FOREIGN KEY ("world_id","owner_id") REFERENCES "public"."person"("world_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person" ADD CONSTRAINT "person_stable_fk" FOREIGN KEY ("world_id","stable_id") REFERENCES "public"."stable"("world_id","id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race" ADD CONSTRAINT "race_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race" ADD CONSTRAINT "race_fixture_fk" FOREIGN KEY ("world_id","fixture_id") REFERENCES "public"."fixture"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "race" ADD CONSTRAINT "race_course_fk" FOREIGN KEY ("world_id","course_id") REFERENCES "public"."course"("world_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stable" ADD CONSTRAINT "stable_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "track" ADD CONSTRAINT "track_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "course_world_track_idx" ON "course" USING btree ("world_id","track_id");--> statement-breakpoint
CREATE INDEX "entry_world_stable_idx" ON "entry" USING btree ("world_id","stable_id");--> statement-breakpoint
CREATE INDEX "entry_world_race_idx" ON "entry" USING btree ("world_id","race_id");--> statement-breakpoint
CREATE INDEX "entry_world_horse_idx" ON "entry" USING btree ("world_id","horse_id");--> statement-breakpoint
CREATE INDEX "entry_world_entered_idx" ON "entry" USING btree ("world_id","entered_at");--> statement-breakpoint
CREATE INDEX "fixture_world_date_idx" ON "fixture" USING btree ("world_id","date");--> statement-breakpoint
CREATE INDEX "horse_world_stable_idx" ON "horse" USING btree ("world_id","stable_id");--> statement-breakpoint
CREATE INDEX "horse_world_owner_idx" ON "horse" USING btree ("world_id","owner_id");--> statement-breakpoint
CREATE INDEX "horse_world_status_idx" ON "horse" USING btree ("world_id","status");--> statement-breakpoint
CREATE INDEX "person_world_stable_idx" ON "person" USING btree ("world_id","stable_id");--> statement-breakpoint
CREATE INDEX "person_world_role_idx" ON "person" USING btree ("world_id","role");--> statement-breakpoint
CREATE INDEX "race_world_date_idx" ON "race" USING btree ("world_id","date");--> statement-breakpoint
CREATE INDEX "race_world_fixture_idx" ON "race" USING btree ("world_id","fixture_id");--> statement-breakpoint
CREATE INDEX "race_world_status_idx" ON "race" USING btree ("world_id","status");--> statement-breakpoint
CREATE INDEX "race_world_entries_close_idx" ON "race" USING btree ("world_id","entries_close_at");--> statement-breakpoint
CREATE INDEX "stable_world_player_idx" ON "stable" USING btree ("world_id","is_player");--> statement-breakpoint
CREATE INDEX "world_user_id_idx" ON "world" USING btree ("user_id");