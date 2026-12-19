-- Add SMS notification channel and human-readable message preview column
ALTER TYPE "NotificationChannel" ADD VALUE IF NOT EXISTS 'SMS';
ALTER TABLE "notification_logs" ADD COLUMN IF NOT EXISTS "message_text" TEXT;
