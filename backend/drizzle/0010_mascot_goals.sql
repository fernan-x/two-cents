CREATE TABLE "celebration_seen" (
	"membership_id" uuid NOT NULL,
	"key" text NOT NULL,
	"seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "celebration_seen_membership_id_key_pk" PRIMARY KEY("membership_id","key")
);
--> statement-breakpoint
CREATE TABLE "goal_change" (
	"id" uuid PRIMARY KEY NOT NULL,
	"budget_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"goal_name" text NOT NULL,
	"actor_membership_id" uuid,
	"action" text NOT NULL,
	"changes" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goal_line" (
	"budget_id" uuid NOT NULL,
	"series_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	CONSTRAINT "goal_line_budget_id_series_id_pk" PRIMARY KEY("budget_id","series_id")
);
--> statement-breakpoint
CREATE TABLE "mascot" (
	"budget_id" uuid PRIMARY KEY NOT NULL,
	"name" text,
	"collar" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "savings_goal" (
	"id" uuid PRIMARY KEY NOT NULL,
	"budget_id" uuid NOT NULL,
	"name" text NOT NULL,
	"target_minor" bigint NOT NULL,
	"target_date" date,
	"starting_minor" bigint NOT NULL,
	"archived_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "savings_goal_target" CHECK ("savings_goal"."target_minor" > 0),
	CONSTRAINT "savings_goal_starting" CHECK ("savings_goal"."starting_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "habit_preference" ADD COLUMN "mascot" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "celebration_seen" ADD CONSTRAINT "celebration_seen_membership_id_membership_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."membership"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_change" ADD CONSTRAINT "goal_change_budget_id_budget_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."budget"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_change" ADD CONSTRAINT "goal_change_actor_membership_id_membership_id_fk" FOREIGN KEY ("actor_membership_id") REFERENCES "public"."membership"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_line" ADD CONSTRAINT "goal_line_budget_id_budget_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."budget"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_line" ADD CONSTRAINT "goal_line_goal_id_savings_goal_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."savings_goal"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mascot" ADD CONSTRAINT "mascot_budget_id_budget_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."budget"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "savings_goal" ADD CONSTRAINT "savings_goal_budget_id_budget_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."budget"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "goal_change_budget_idx" ON "goal_change" USING btree ("budget_id","created_at");--> statement-breakpoint
CREATE INDEX "goal_line_goal_idx" ON "goal_line" USING btree ("goal_id");--> statement-breakpoint
CREATE INDEX "savings_goal_budget_idx" ON "savings_goal" USING btree ("budget_id");