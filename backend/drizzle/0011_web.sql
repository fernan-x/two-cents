ALTER TYPE "public"."push_platform" ADD VALUE 'web';--> statement-breakpoint
ALTER TABLE "push_device" ALTER COLUMN "expo_push_token" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "push_device" ADD COLUMN "web_endpoint" text;--> statement-breakpoint
ALTER TABLE "push_device" ADD COLUMN "web_p256dh" text;--> statement-breakpoint
ALTER TABLE "push_device" ADD COLUMN "web_auth" text;--> statement-breakpoint
ALTER TABLE "auth_identities" ADD COLUMN "apple_client_id" text;--> statement-breakpoint
ALTER TABLE "pending_links" ADD COLUMN "apple_client_id" text;--> statement-breakpoint
ALTER TABLE "push_device" ADD CONSTRAINT "push_device_web_endpoint_unique" UNIQUE("web_endpoint");--> statement-breakpoint
ALTER TABLE "push_device" ADD CONSTRAINT "push_device_one_target" CHECK (num_nonnulls("push_device"."expo_push_token", "push_device"."web_endpoint") = 1 AND num_nonnulls("push_device"."web_endpoint", "push_device"."web_p256dh", "push_device"."web_auth") IN (0, 3));