-- AlterTable: allow nullable created_by_user_id on stock_transactions for guest e-commerce checkouts
ALTER TABLE "stock_transactions" DROP CONSTRAINT "stock_transactions_created_by_user_id_fkey";
ALTER TABLE "stock_transactions" ALTER COLUMN "created_by_user_id" DROP NOT NULL;
ALTER TABLE "stock_transactions" ADD CONSTRAINT "stock_transactions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
