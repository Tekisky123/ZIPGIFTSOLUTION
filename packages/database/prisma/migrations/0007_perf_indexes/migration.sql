-- Composite performance indexes for hot storefront, catalog, order, and analytics queries
CREATE INDEX IF NOT EXISTS products_active_listing_idx
  ON products (deleted_at, status, created_at DESC);

CREATE INDEX IF NOT EXISTS product_variants_active_lookup_idx
  ON product_variants (deleted_at, is_active, product_id);

CREATE INDEX IF NOT EXISTS orders_branch_status_created_idx
  ON orders (branch_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS coupons_wheel_active_idx
  ON coupons (is_active, min_order_amount);

CREATE INDEX IF NOT EXISTS inventory_balances_avail_idx
  ON inventory_balances (variant_id, available_qty);
