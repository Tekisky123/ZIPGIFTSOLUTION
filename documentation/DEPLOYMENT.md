# GiftSolutionOnline — Production Deployment & Operations Guide

## 1. Prerequisites
- Docker Engine 24+ & Docker Compose v2
- Domain DNS A-records pointing to your VPS/server:
  - `giftsolutiononline.com` (Storefront)
  - `admin.giftsolutiononline.com` (Admin & Owner ERP)
  - `pos.giftsolutiononline.com` (Offline-First POS PWA)
  - `api.giftsolutiononline.com` (Unified REST API)

## 2. Environment Setup
1. Copy `.env.example` to `.env` and populate strong random 64-character secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.
2. Configure PostgreSQL, Redis, Cloudinary/S3, Razorpay/Cashfree, Shiprocket, and WhatsApp Business API credentials.

## 3. Production Boot (Docker Compose)
```bash
docker compose -f infrastructure/docker-compose.prod.yml up -d --build
```

## 4. Database Migration & Initial Seeding
Run against the running PostgreSQL container:
```bash
pnpm --filter @gso/database db:migrate:deploy
pnpm --filter @gso/database db:seed
```
This creates all tables, PostgreSQL constraints, the 7 RBAC roles, standard Indian GST slabs, 13 gift categories, and the default Nanded branch (`NND01`).

## 5. Backups & Restore Verification
Automated backup script: `infrastructure/scripts/backup-postgres.sh` (retains 14 days of gzipped `pg_dump` snapshots).
Test restore periodically into a staging database with `gunzip -c backup.sql.gz | psql "$STAGING_DATABASE_URL"`.
