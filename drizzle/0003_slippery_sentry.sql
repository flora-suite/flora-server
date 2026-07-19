CREATE TYPE "public"."registration_status" AS ENUM('pending', 'completed', 'expired');--> statement-breakpoint
CREATE TABLE "device_registration_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"machine_id" text NOT NULL,
	"hostname" text,
	"platform" text,
	"ip_address" text,
	"system_info" text,
	"user_id" text,
	"organization_id" text,
	"device_name" text,
	"device_type" text,
	"watch_paths" text,
	"device_id" text,
	"device_token" text,
	"status" "registration_status" DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "device_registration_requests_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "device_registration_requests" ADD CONSTRAINT "device_registration_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_registration_requests" ADD CONSTRAINT "device_registration_requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_registration_requests" ADD CONSTRAINT "device_registration_requests_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE set null ON UPDATE no action;