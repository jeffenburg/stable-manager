ALTER TABLE "course" ADD COLUMN "stiffness" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "stiffness_soft" integer;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "tightness" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "pace_bias" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "traffic_risk" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "course" ADD COLUMN "ground_sensitivity" integer NOT NULL;