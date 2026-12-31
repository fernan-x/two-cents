CREATE TABLE "member_transfer" (
	"month_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"marked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "member_transfer_month_id_membership_id_pk" PRIMARY KEY("month_id","membership_id"),
	CONSTRAINT "member_transfer_amount_positive" CHECK ("member_transfer"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "recap_preference" (
	"membership_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "budget_month" ADD COLUMN "recap_queued_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "member_transfer" ADD CONSTRAINT "member_transfer_month_id_budget_month_id_fk" FOREIGN KEY ("month_id") REFERENCES "public"."budget_month"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_transfer" ADD CONSTRAINT "member_transfer_membership_id_membership_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."membership"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recap_preference" ADD CONSTRAINT "recap_preference_membership_id_membership_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."membership"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
UPDATE "budget_month" SET "recap_queued_at" = coalesce("closed_at", now()) WHERE "status" = 'closed';
