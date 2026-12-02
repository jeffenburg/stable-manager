-- Row Level Security on every world table (DESIGN.md §18 Session 3).
--
-- The API connects as the service role, which bypasses RLS; the postgres role
-- that runs migrations and the harness owns the tables and is not subject to
-- it either (no FORCE ROW LEVEL SECURITY). These policies are defence in depth
-- for any future client that talks to Postgres directly with a user JWT: a
-- user sees and changes only the worlds whose user_id is their auth.uid().
--
-- auth.uid() is wrapped in (select ...) so Postgres evaluates it once per
-- statement rather than once per row.

ALTER TABLE "world" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "track" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "course" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stable" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "person" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "horse" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fixture" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "race" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "entry" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE POLICY "world_owner_all" ON "world"
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));--> statement-breakpoint

CREATE POLICY "track_owner_all" ON "track"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "track".world_id AND w.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "track".world_id AND w.user_id = (select auth.uid())));--> statement-breakpoint

CREATE POLICY "course_owner_all" ON "course"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "course".world_id AND w.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "course".world_id AND w.user_id = (select auth.uid())));--> statement-breakpoint

CREATE POLICY "stable_owner_all" ON "stable"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "stable".world_id AND w.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "stable".world_id AND w.user_id = (select auth.uid())));--> statement-breakpoint

CREATE POLICY "person_owner_all" ON "person"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "person".world_id AND w.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "person".world_id AND w.user_id = (select auth.uid())));--> statement-breakpoint

CREATE POLICY "horse_owner_all" ON "horse"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "horse".world_id AND w.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "horse".world_id AND w.user_id = (select auth.uid())));--> statement-breakpoint

CREATE POLICY "fixture_owner_all" ON "fixture"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "fixture".world_id AND w.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "fixture".world_id AND w.user_id = (select auth.uid())));--> statement-breakpoint

CREATE POLICY "race_owner_all" ON "race"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "race".world_id AND w.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "race".world_id AND w.user_id = (select auth.uid())));--> statement-breakpoint

CREATE POLICY "entry_owner_all" ON "entry"
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "entry".world_id AND w.user_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "world" w WHERE w.id = "entry".world_id AND w.user_id = (select auth.uid())));
