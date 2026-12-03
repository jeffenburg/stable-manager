CREATE TABLE "transaction" (
	"world_id" uuid NOT NULL,
	"id" text NOT NULL,
	"stable_id" text NOT NULL,
	"date" date NOT NULL,
	"category" text NOT NULL,
	"amount" double precision NOT NULL,
	"counterparty" text,
	"reference" text,
	"note" text NOT NULL,
	CONSTRAINT "transaction_world_id_id_pk" PRIMARY KEY("world_id","id")
);
--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_world_id_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction" ADD CONSTRAINT "transaction_stable_fk" FOREIGN KEY ("world_id","stable_id") REFERENCES "public"."stable"("world_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transaction_world_stable_idx" ON "transaction" USING btree ("world_id","stable_id","date");