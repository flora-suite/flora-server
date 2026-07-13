CREATE TYPE "public"."recording_status" AS ENUM('uploading', 'processing', 'ready', 'error');--> statement-breakpoint
CREATE TYPE "public"."upload_session_status" AS ENUM('pending', 'uploading', 'completing', 'completed', 'aborted', 'expired');--> statement-breakpoint
CREATE TABLE "upload_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"device_id" text NOT NULL,
	"filename" text NOT NULL,
	"size" bigint NOT NULL,
	"checksum" text NOT NULL,
	"file_type" text NOT NULL,
	"chunk_size" integer NOT NULL,
	"total_chunks" integer NOT NULL,
	"metadata" jsonb,
	"s3_upload_id" text,
	"s3_key" text,
	"uploaded_chunks" jsonb DEFAULT '[]'::jsonb,
	"status" "upload_session_status" DEFAULT 'pending' NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recordings" ALTER COLUMN "duration" SET DATA TYPE real;--> statement-breakpoint
ALTER TABLE "recordings" ALTER COLUMN "duration" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "recordings" ALTER COLUMN "topic_count" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "machine_id" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "checksum" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "status" "recording_status" DEFAULT 'uploading' NOT NULL;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "error_message" text;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "message_count" bigint;--> statement-breakpoint
ALTER TABLE "recordings" ADD COLUMN "topics" jsonb;--> statement-breakpoint
ALTER TABLE "upload_sessions" ADD CONSTRAINT "upload_sessions_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_machine_id_unique" UNIQUE("machine_id");