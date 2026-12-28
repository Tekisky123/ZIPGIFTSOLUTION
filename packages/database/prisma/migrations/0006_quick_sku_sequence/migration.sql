-- Sequential GS-000001 SKU allocator safe under concurrent product creation
CREATE SEQUENCE IF NOT EXISTS gs_sku_seq START WITH 1 INCREMENT BY 1;

-- Advance sequence past any pre-existing GS-XXXXXX SKUs in product_variants
DO $$
DECLARE
  max_existing BIGINT;
BEGIN
  SELECT COALESCE(
    MAX(
      CASE
        WHEN sku ~ '^GS-[0-9]+$' THEN SUBSTRING(sku FROM 4)::BIGINT
        ELSE 0
      END
    ),
    0
  )
  INTO max_existing
  FROM product_variants;

  IF max_existing > 0 THEN
    PERFORM setval('gs_sku_seq', max_existing, true);
  END IF;
END $$;

-- Fast lookup index for idempotent inventory reference deduplication
CREATE INDEX IF NOT EXISTS stock_transactions_ref_lookup_idx
  ON stock_transactions (reference_type, reference_code, variant_id);
