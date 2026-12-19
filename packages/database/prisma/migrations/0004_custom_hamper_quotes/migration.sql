-- Custom bespoke gift hamper quote requests (reference images, Instagram reels & admin estimate approval)
CREATE TYPE "CustomQuoteStatus" AS ENUM ('PENDING_QUOTE', 'QUOTED_APPROVED', 'CONVERTED_TO_ORDER', 'REJECTED');

CREATE TABLE "custom_hamper_quotes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "quote_number" VARCHAR(40) NOT NULL,
    "customer_id" UUID NOT NULL,
    "recipient_type" VARCHAR(120) NOT NULL,
    "contact_phone" VARCHAR(20) NOT NULL,
    "delivery_address" TEXT NOT NULL,
    "target_delivery_date" DATE,
    "reference_image_urls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "instagram_url" VARCHAR(500),
    "selected_items" JSONB,
    "customer_notes" TEXT,
    "status" "CustomQuoteStatus" NOT NULL DEFAULT 'PENDING_QUOTE',
    "approved_amount" DECIMAL(14,2),
    "admin_estimate_note" TEXT,
    "approved_by_user_id" UUID,
    "approved_at" TIMESTAMP(3),
    "order_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "custom_hamper_quotes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "custom_hamper_quotes_quote_number_key" ON "custom_hamper_quotes"("quote_number");
CREATE UNIQUE INDEX "custom_hamper_quotes_order_id_key" ON "custom_hamper_quotes"("order_id");
CREATE INDEX "custom_hamper_quotes_customer_id_created_at_idx" ON "custom_hamper_quotes"("customer_id", "created_at" DESC);
CREATE INDEX "custom_hamper_quotes_status_created_at_idx" ON "custom_hamper_quotes"("status", "created_at" DESC);

ALTER TABLE "custom_hamper_quotes" ADD CONSTRAINT "custom_hamper_quotes_customer_id_fkey"
  FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "custom_hamper_quotes" ADD CONSTRAINT "custom_hamper_quotes_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
