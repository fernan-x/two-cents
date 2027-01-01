CREATE TABLE "habit_preference" (
	"membership_id" uuid PRIMARY KEY NOT NULL,
	"streak" boolean DEFAULT true NOT NULL,
	"badges" boolean DEFAULT true NOT NULL,
	"nudges" boolean DEFAULT false NOT NULL,
	"nudge_hour" smallint DEFAULT 19 NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "habit_preference_not_at_night" CHECK ("habit_preference"."nudge_hour" BETWEEN 9 AND 20)
);
--> statement-breakpoint
CREATE TABLE "month_review" (
	"month_id" uuid PRIMARY KEY NOT NULL,
	"completed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nothing_spent_day" (
	"budget_id" uuid NOT NULL,
	"day" date NOT NULL,
	"confirmed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "nothing_spent_day_budget_id_day_pk" PRIMARY KEY("budget_id","day")
);
--> statement-breakpoint
CREATE TABLE "nudge_log" (
	"user_id" uuid NOT NULL,
	"sent_on" date NOT NULL,
	"budget_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"month_id" uuid,
	CONSTRAINT "nudge_log_user_id_sent_on_pk" PRIMARY KEY("user_id","sent_on"),
	CONSTRAINT "nudge_log_kind" CHECK (("nudge_log"."kind" = 'review' AND "nudge_log"."month_id" IS NOT NULL) OR ("nudge_log"."kind" = 'check_in' AND "nudge_log"."month_id" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "budget" ADD COLUMN "habits_since" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "push_device" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "habit_preference" ADD CONSTRAINT "habit_preference_membership_id_membership_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."membership"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "month_review" ADD CONSTRAINT "month_review_month_id_budget_month_id_fk" FOREIGN KEY ("month_id") REFERENCES "public"."budget_month"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nothing_spent_day" ADD CONSTRAINT "nothing_spent_day_budget_id_budget_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."budget"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nudge_log" ADD CONSTRAINT "nudge_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nudge_log" ADD CONSTRAINT "nudge_log_budget_id_budget_id_fk" FOREIGN KEY ("budget_id") REFERENCES "public"."budget"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nudge_log" ADD CONSTRAINT "nudge_log_month_id_budget_month_id_fk" FOREIGN KEY ("month_id") REFERENCES "public"."budget_month"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "nudge_log_budget_idx" ON "nudge_log" USING btree ("budget_id");--> statement-breakpoint
CREATE INDEX "month_change_entity_idx" ON "month_change" USING btree ("entity_id");--> statement-breakpoint
UPDATE "budget" SET "habits_since" = now();
