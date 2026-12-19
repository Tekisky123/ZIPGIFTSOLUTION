# GiftSolutionOnline — Database Relationships & Ledger Invariants

## Core Schema (`packages/database/prisma/schema.prisma`)

1. **Identity & RBAC**: `users` ↔ `user_roles` ↔ `roles` ↔ `role_permissions` ↔ `permissions`, backed by `refresh_sessions` (hashed tokens + reuse detection), `password_reset_tokens`, `login_histories`, and immutable `audit_logs`.
2. **Multi-Branch & Registers**: `branches` (`NND01` Nanded default) → `warehouses` (shop floor & backroom) and `cash_registers` → `cash_sessions` (`uq_cash_sessions_one_open_per_register`) → `cash_movements`.
3. **Catalog & GST**: `categories` (self-referencing tree), `brands`, `gst_tax_slabs`, `products` → `product_variants` → `barcodes`, `product_images`, `price_change_logs`, and `bulk_import_jobs`.
4. **Centralized Inventory Ledger**:
   - `inventory_balances` holds current `onHandQty`, `reservedQty`, `damagedQty`, `availableQty`, and Moving Weighted Average Cost (`avgLandedCost`) per `(warehouseId, variantId)`.
   - `stock_transactions` is an append-only immutable ledger recording `previousOnHand`, `newOnHand`, `previousReserved`, `newReserved`, `unitCost`, `referenceType`, `referenceId`, `negativeStockOverride`, and `createdByUserId`.
   - `chk_inventory_reserved_non_negative` enforces `reserved_qty >= 0` at the PostgreSQL constraint level.
5. **Purchasing & Landed Cost**: `suppliers` → `purchase_orders` → `purchase_receipts` (GRN allocating `freightCost` + `otherLandedCosts` proportionally into `effectiveLandedUnitCost`) → `purchase_returns`, `supplier_payments`, and `supplier_payment_allocations`.
6. **Unified Sales (`ONLINE` & `POS`)**: `orders` → `order_items` (persisting `unitCogsSnapshot` + GST breakdown + gift personalisation), `order_status_histories`, `payments`, `payment_webhook_events` (`UNIQUE(gateway, event_id)`), `invoices`, `shipments`, `order_returns`, `refunds`, and `pos_offline_sync_logs` (`UNIQUE(client_tx_id)`).
7. **Financials & Notifications**: `expenses`, `expense_categories`, `financial_transactions` (immutable ledger), `daily_closing_reports` (`UNIQUE(branch_id, closing_date)`), and `notification_logs`.
