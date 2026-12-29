import { prisma, Prisma } from '@gso/database';
import {
  AppError,
  ErrorCodes,
  generateEan13,
  generateSku,
  slugify,
} from '@gso/shared';
import type {
  BulkCreateProductsInput,
  BulkPriceUpdateInput,
  CreateBrandInput,
  CreateCategoryInput,
  CreateProductInput,
  UpdateProductInput,
  UpdateVariantInput,
} from '@gso/validations';
import { ResponseCache } from '../../config/cache.js';
import { AuditService } from '../audit/audit.service.js';
import { postOpeningStockMovement } from './catalog.opening-stock.js';

export const CatalogService = {
  // ---- CATEGORIES ----
  async listCategories() {
    return ResponseCache.getOrSet('catalog:categories', 120_000, () =>
      prisma.category.findMany({
        where: { deletedAt: null },
        include: {
          parent: { select: { id: true, name: true, slug: true } },
          _count: { select: { products: true, children: true } },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      })
    );
  },

  async createCategory(input: CreateCategoryInput, actorUserId: string, ip?: string | null) {
    const slug = input.slug ? slugify(input.slug) : slugify(input.name);
    const existing = await prisma.category.findUnique({ where: { slug } });
    if (existing) {
      throw new AppError(`Category slug "${slug}" already exists`, 409, ErrorCodes.CONFLICT);
    }
    const created = await prisma.category.create({
      data: {
        parentId: input.parentId ?? null,
        name: input.name,
        slug,
        description: input.description,
        imageUrl: input.imageUrl,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
    });
    await AuditService.record({
      actorUserId,
      action: 'CATEGORY_CREATED',
      entityType: 'Category',
      entityId: created.id,
      afterState: created,
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();
    return created;
  },

  async updateCategory(
    id: string,
    input: Partial<CreateCategoryInput>,
    actorUserId: string,
    ip?: string | null
  ) {
    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing || existing.deletedAt) {
      throw new AppError('Category not found', 404, ErrorCodes.NOT_FOUND);
    }
    const updated = await prisma.category.update({
      where: { id },
      data: {
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.slug !== undefined ? { slug: slugify(input.slug) } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    await AuditService.record({
      actorUserId,
      action: 'CATEGORY_UPDATED',
      entityType: 'Category',
      entityId: id,
      beforeState: existing,
      afterState: updated,
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();
    return updated;
  },

  async deleteCategory(id: string, actorUserId: string, ip?: string | null) {
    const productCount = await prisma.product.count({
      where: { categoryId: id, deletedAt: null },
    });
    if (productCount > 0) {
      throw new AppError(
        'Cannot delete category with active products',
        409,
        ErrorCodes.CONFLICT
      );
    }
    const deleted = await prisma.category.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await AuditService.record({
      actorUserId,
      action: 'CATEGORY_DELETED',
      entityType: 'Category',
      entityId: id,
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();
    return deleted;
  },

  // ---- BRANDS & GST SLABS ----
  async listBrands() {
    return ResponseCache.getOrSet('catalog:brands', 120_000, () =>
      prisma.brand.findMany({
        where: { deletedAt: null },
        orderBy: { name: 'asc' },
      })
    );
  },

  async createBrand(input: CreateBrandInput, actorUserId: string, ip?: string | null) {
    const slug = input.slug ? slugify(input.slug) : slugify(input.name);
    const created = await prisma.brand.create({
      data: {
        name: input.name,
        slug,
        logoUrl: input.logoUrl,
        isActive: input.isActive,
      },
    });
    await AuditService.record({
      actorUserId,
      action: 'BRAND_CREATED',
      entityType: 'Brand',
      entityId: created.id,
      afterState: created,
      ipAddress: ip,
    });
    ResponseCache.invalidatePrefix('catalog:brands');
    return created;
  },

  async listGstSlabs() {
    return ResponseCache.getOrSet('catalog:gst-slabs', 120_000, () =>
      prisma.gstTaxSlab.findMany({
        where: { isActive: true },
        orderBy: { ratePercent: 'asc' },
      })
    );
  },

  async createGstSlab(input: { name: string; hsnCode: string; ratePercent: number }) {
    const created = await prisma.gstTaxSlab.create({
      data: {
        name: input.name,
        hsnCode: input.hsnCode,
        ratePercent: new Prisma.Decimal(input.ratePercent),
      },
    });
    ResponseCache.invalidatePrefix('catalog:gst-slabs');
    return created;
  },

  // ---- PRODUCTS & VARIANTS ----
  async listProducts(params: {
    page: number;
    limit: number;
    search?: string;
    categoryId?: string;
    brandId?: string;
    status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
    minPrice?: number;
    maxPrice?: number;
    inStockOnly?: boolean;
  }) {
    const cacheKey = `catalog:products:${JSON.stringify({
      p: params.page,
      l: params.limit,
      s: params.search ?? '',
      c: params.categoryId ?? '',
      b: params.brandId ?? '',
      st: params.status ?? '',
      min: params.minPrice ?? '',
      max: params.maxPrice ?? '',
      is: Boolean(params.inStockOnly),
    })}`;

    return ResponseCache.getOrSet(cacheKey, 20_000, async () => {
      const where: Prisma.ProductWhereInput = {
        deletedAt: null,
        ...(params.brandId ? { brandId: params.brandId } : {}),
        ...(params.status ? { status: params.status } : {}),
      };

      if (params.categoryId) {
        const allCategories = await this.listCategories();
        const childIds = allCategories
          .filter((c) => c.parentId === params.categoryId)
          .map((c) => c.id);
        where.categoryId =
          childIds.length > 0 ? { in: [params.categoryId, ...childIds] } : params.categoryId;
      }

      if (params.search) {
        where.OR = [
          { name: { contains: params.search, mode: 'insensitive' } },
          { tags: { has: params.search.toLowerCase() } },
          {
            variants: {
              some: {
                OR: [
                  { sku: { contains: params.search, mode: 'insensitive' } },
                  { barcodes: { some: { barcode: { contains: params.search } } } },
                ],
              },
            },
          },
        ];
      }

      if (params.minPrice !== undefined || params.maxPrice !== undefined || params.inStockOnly) {
        where.variants = {
          some: {
            deletedAt: null,
            ...(params.minPrice !== undefined || params.maxPrice !== undefined
              ? {
                  sellingPrice: {
                    ...(params.minPrice !== undefined
                      ? { gte: new Prisma.Decimal(params.minPrice) }
                      : {}),
                    ...(params.maxPrice !== undefined
                      ? { lte: new Prisma.Decimal(params.maxPrice) }
                      : {}),
                  },
                }
              : {}),
            ...(params.inStockOnly
              ? {
                  isActive: true,
                  inventoryBalances: {
                    some: {
                      availableQty: { gt: 0 },
                      branch: { isDefault: true, isActive: true, deletedAt: null },
                      warehouse: { isDamagedBin: false, isActive: true },
                    },
                  },
                }
              : {}),
          },
        };
      }

      const [items, total] = await Promise.all([
        prisma.product.findMany({
          where,
          select: {
            id: true,
            categoryId: true,
            brandId: true,
            gstSlabId: true,
            name: true,
            slug: true,
            shortDescription: true,
            status: true,
            isCustomizable: true,
            isTaxInclusive: true,
            hasVariants: true,
            tags: true,
            createdAt: true,
            updatedAt: true,
            category: {
              select: {
                id: true,
                name: true,
                slug: true,
                parentId: true,
                parent: { select: { id: true, name: true, slug: true } },
              },
            },
            brand: { select: { id: true, name: true } },
            gstSlab: { select: { id: true, name: true, hsnCode: true, ratePercent: true } },
            images: {
              select: { id: true, url: true, altText: true, sortOrder: true, isPrimary: true },
              orderBy: { sortOrder: 'asc' },
            },
            variants: {
              where: { deletedAt: null },
              select: {
                id: true,
                productId: true,
                sku: true,
                variantName: true,
                color: true,
                size: true,
                purchasePrice: true,
                mrp: true,
                sellingPrice: true,
                discountPrice: true,
                lowStockThreshold: true,
                isActive: true,
                createdAt: true,
                barcodes: { select: { id: true, barcode: true, format: true, isPrimary: true } },
                inventoryBalances: {
                  where: {
                    branch: { isDefault: true, isActive: true, deletedAt: null },
                    warehouse: { isDamagedBin: false, isActive: true },
                  },
                  select: { availableQty: true },
                },
              },
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip: (params.page - 1) * params.limit,
          take: params.limit,
        }),
        prisma.product.count({ where }),
      ]);

      return {
        items,
        meta: {
          page: params.page,
          limit: params.limit,
          total,
          totalPages: Math.ceil(total / params.limit),
        },
      };
    });
  },

  async getProductById(id: string) {
    return ResponseCache.getOrSet(`catalog:product:${id}`, 20_000, async () => {
      const product = await prisma.product.findUnique({
        where: { id },
        include: {
          category: true,
          brand: true,
          gstSlab: true,
          images: { orderBy: { sortOrder: 'asc' } },
          variants: {
            where: { deletedAt: null },
            include: { barcodes: true },
          },
        },
      });
      if (!product || product.deletedAt) {
        throw new AppError('Product not found', 404, ErrorCodes.NOT_FOUND);
      }
      return product;
    });
  },

  async lookupBarcode(code: string) {
    const clean = code.trim();
    const barcodeRecord = await prisma.barcode.findUnique({
      where: { barcode: clean },
      include: {
        variant: {
          include: {
            product: {
              include: { category: true, gstSlab: true, images: { take: 1, orderBy: { sortOrder: 'asc' } } },
            },
            barcodes: true,
            inventoryBalances: {
              where: { warehouse: { isDamagedBin: false, isActive: true } },
              select: { branchId: true, availableQty: true, onHandQty: true },
            },
          },
        },
      },
    });

    if (
      barcodeRecord &&
      !barcodeRecord.variant.deletedAt &&
      !barcodeRecord.variant.product.deletedAt
    ) {
      return barcodeRecord;
    }

    // Fallback: match directly by SKU (case-insensitive) so both USB barcode scans & SKU searches work identically
    const variantBySku = await prisma.productVariant.findFirst({
      where: {
        sku: { equals: clean, mode: 'insensitive' },
        deletedAt: null,
        product: { deletedAt: null },
      },
      include: {
        product: {
          include: { category: true, gstSlab: true, images: { take: 1, orderBy: { sortOrder: 'asc' } } },
        },
        barcodes: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }] },
        inventoryBalances: {
          where: { warehouse: { isDamagedBin: false, isActive: true } },
          select: { branchId: true, availableQty: true, onHandQty: true },
        },
      },
    });

    if (!variantBySku) {
      throw new AppError(`No active product found for barcode or SKU ${clean}`, 404, ErrorCodes.NOT_FOUND);
    }

    return {
      id: variantBySku.barcodes[0]?.id ?? variantBySku.id,
      variantId: variantBySku.id,
      barcode: variantBySku.barcodes[0]?.barcode ?? variantBySku.sku,
      format: variantBySku.barcodes[0]?.format ?? 'CODE128',
      isPrimary: true,
      variant: variantBySku,
    };
  },

  async createProduct(input: CreateProductInput, actorUserId: string, ip?: string | null) {
    const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category || category.deletedAt) {
      throw new AppError('Category not found', 404, ErrorCodes.NOT_FOUND);
    }

    const baseSlug = input.slug ? slugify(input.slug) : slugify(input.name);
    const slugExists = await prisma.product.findUnique({ where: { slug: baseSlug } });
    const finalSlug = slugExists ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          categoryId: input.categoryId,
          brandId: input.brandId ?? null,
          gstSlabId: input.gstSlabId,
          name: input.name,
          slug: finalSlug,
          shortDescription: input.shortDescription,
          description: input.description,
          status: input.status,
          isCustomizable: input.isCustomizable,
          customizationConfig: input.customizationConfig
            ? (input.customizationConfig as Prisma.InputJsonValue)
            : undefined,
          isTaxInclusive: input.isTaxInclusive,
          hasVariants: input.hasVariants || input.variants.length > 1,
          tags: input.tags.map((t) => t.toLowerCase()),
        },
      });

      if (input.images.length > 0) {
        await tx.productImage.createMany({
          data: input.images.map((img, idx) => ({
            productId: product.id,
            url: img.url,
            publicId: img.publicId ?? null,
            altText: img.altText ?? input.name,
            sortOrder: img.sortOrder ?? idx,
            isPrimary: img.isPrimary ?? idx === 0,
          })),
        });
      }

      for (const v of input.variants) {
        const sku =
          v.sku ??
          generateSku({
            categoryCode: category.name,
            productName: input.name,
            color: v.color,
            size: v.size,
          });
        const variant = await tx.productVariant.create({
          data: {
            productId: product.id,
            sku,
            variantName: v.variantName,
            color: v.color ?? null,
            size: v.size ?? null,
            attributes: v.attributes ? (v.attributes as Prisma.InputJsonValue) : undefined,
            purchasePrice: new Prisma.Decimal(v.purchasePrice),
            mrp: new Prisma.Decimal(v.mrp),
            sellingPrice: new Prisma.Decimal(v.sellingPrice),
            discountPrice:
              v.discountPrice !== undefined && v.discountPrice !== null
                ? new Prisma.Decimal(v.discountPrice)
                : null,
            weightGrams: v.weightGrams !== undefined ? new Prisma.Decimal(v.weightGrams) : null,
            lengthCm: v.lengthCm !== undefined ? new Prisma.Decimal(v.lengthCm) : null,
            widthCm: v.widthCm !== undefined ? new Prisma.Decimal(v.widthCm) : null,
            heightCm: v.heightCm !== undefined ? new Prisma.Decimal(v.heightCm) : null,
            lowStockThreshold: new Prisma.Decimal(v.lowStockThreshold),
          },
        });

        await tx.barcode.create({
          data: {
            variantId: variant.id,
            barcode: v.barcode ?? generateEan13(),
            format: v.barcodeFormat,
            isPrimary: true,
          },
        });

        if (v.openingStock && v.openingStock > 0) {
          await postOpeningStockMovement(tx, {
            branchId: input.openingStockBranchId,
            variantId: variant.id,
            sku,
            quantity: v.openingStock,
            unitCost: v.purchasePrice,
            actorUserId,
          });
        }
      }

      return tx.product.findUniqueOrThrow({
        where: { id: product.id },
        include: {
          category: true,
          brand: true,
          gstSlab: true,
          images: true,
          variants: { include: { barcodes: true } },
        },
      });
    });

    await AuditService.record({
      actorUserId,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: created.id,
      afterState: { name: created.name, variantCount: created.variants.length },
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();

    return created;
  },

  async updateProduct(
    productId: string,
    input: UpdateProductInput,
    actorUserId: string,
    ip?: string | null
  ) {
    const existing = await prisma.product.findUnique({
      where: { id: productId },
      include: { images: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!existing || existing.deletedAt) {
      throw new AppError('Product not found', 404, ErrorCodes.NOT_FOUND);
    }

    if (input.categoryId) {
      const cat = await prisma.category.findUnique({ where: { id: input.categoryId } });
      if (!cat || cat.deletedAt) {
        throw new AppError('Category not found', 404, ErrorCodes.NOT_FOUND);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.product.update({
        where: { id: productId },
        data: {
          ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
          ...(input.brandId !== undefined ? { brandId: input.brandId } : {}),
          ...(input.gstSlabId !== undefined ? { gstSlabId: input.gstSlabId } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.shortDescription !== undefined
            ? { shortDescription: input.shortDescription }
            : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.isCustomizable !== undefined ? { isCustomizable: input.isCustomizable } : {}),
          ...(input.isTaxInclusive !== undefined ? { isTaxInclusive: input.isTaxInclusive } : {}),
        },
      });

      if (input.images && input.images.length > 0) {
        await tx.productImage.deleteMany({ where: { productId } });
        await tx.productImage.createMany({
          data: input.images.map((img, idx) => ({
            productId,
            url: img.url,
            publicId: img.publicId ?? null,
            altText: img.altText ?? next.name,
            sortOrder: img.sortOrder ?? idx,
            isPrimary: img.isPrimary ?? idx === 0,
          })),
        });
      }

      return tx.product.findUniqueOrThrow({
        where: { id: productId },
        include: {
          category: { include: { parent: { select: { id: true, name: true, slug: true } } } },
          gstSlab: true,
          images: { orderBy: { sortOrder: 'asc' } },
          variants: { where: { deletedAt: null }, include: { barcodes: true } },
        },
      });
    });

    await AuditService.record({
      actorUserId,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: productId,
      beforeState: { name: existing.name, categoryId: existing.categoryId, status: existing.status },
      afterState: { name: updated.name, categoryId: updated.categoryId, status: updated.status },
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();

    return updated;
  },

  async deleteProduct(productId: string, actorUserId: string, ip?: string | null) {
    const existing = await prisma.product.findUnique({
      where: { id: productId },
      include: {
        variants: {
          where: { deletedAt: null },
          select: { id: true, sku: true },
        },
      },
    });
    if (!existing || existing.deletedAt) {
      throw new AppError('Product not found', 404, ErrorCodes.NOT_FOUND);
    }

    const variantIds = existing.variants.map((v) => v.id);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      if (variantIds.length > 0) {
        const orderRefs = await tx.orderItem.count({
          where: { variantId: { in: variantIds } },
        });

        await tx.cartItem.deleteMany({ where: { variantId: { in: variantIds } } });
        await tx.wishlistItem.deleteMany({ where: { variantId: { in: variantIds } } });
        await tx.barcode.deleteMany({ where: { variantId: { in: variantIds } } });

        if (orderRefs === 0) {
          await tx.inventoryBalance.deleteMany({
            where: { variantId: { in: variantIds } },
          });
        }

        await tx.productVariant.updateMany({
          where: { productId },
          data: {
            deletedAt: now,
            isActive: false,
          },
        });
      }

      await tx.product.update({
        where: { id: productId },
        data: {
          deletedAt: now,
          status: 'ARCHIVED',
          slug: `${existing.slug}-del-${now.getTime().toString(36)}`.slice(0, 220),
        },
      });
    });

    await AuditService.record({
      actorUserId,
      action: 'PRODUCT_DELETED',
      entityType: 'Product',
      entityId: productId,
      beforeState: {
        name: existing.name,
        slug: existing.slug,
        skus: existing.variants.map((v) => v.sku),
      },
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();

    return {
      id: productId,
      name: existing.name,
      deleted: true,
    };
  },

  async bulkCreateProducts(
    input: BulkCreateProductsInput,
    actorUserId: string,
    ip?: string | null
  ) {
    const createdIds: string[] = [];
    const errors: Array<{ row: number; name: string; message: string }> = [];

    for (let i = 0; i < input.items.length; i++) {
      const item = input.items[i]!;
      try {
        const created = await this.createProduct(item, actorUserId, ip);
        createdIds.push(created.id);
      } catch (err) {
        errors.push({
          row: i + 1,
          name: item.name,
          message: err instanceof Error ? err.message : 'Failed to create item',
        });
      }
    }

    return {
      totalRows: input.items.length,
      createdCount: createdIds.length,
      failedCount: errors.length,
      createdIds,
      errors,
    };
  },

  async updateVariant(
    variantId: string,
    input: UpdateVariantInput,
    actorUserId: string,
    ip?: string | null
  ) {
    const existing = await prisma.productVariant.findUnique({ where: { id: variantId } });
    if (!existing || existing.deletedAt) {
      throw new AppError('Product variant not found', 404, ErrorCodes.NOT_FOUND);
    }

    const priceChanged =
      (input.purchasePrice !== undefined &&
        Number(existing.purchasePrice) !== input.purchasePrice) ||
      (input.sellingPrice !== undefined &&
        Number(existing.sellingPrice) !== input.sellingPrice) ||
      (input.discountPrice !== undefined &&
        (existing.discountPrice === null ? null : Number(existing.discountPrice)) !==
          input.discountPrice);

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.productVariant.update({
        where: { id: variantId },
        data: {
          ...(input.variantName !== undefined ? { variantName: input.variantName } : {}),
          ...(input.color !== undefined ? { color: input.color } : {}),
          ...(input.size !== undefined ? { size: input.size } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.purchasePrice !== undefined
            ? { purchasePrice: new Prisma.Decimal(input.purchasePrice) }
            : {}),
          ...(input.mrp !== undefined ? { mrp: new Prisma.Decimal(input.mrp) } : {}),
          ...(input.sellingPrice !== undefined
            ? { sellingPrice: new Prisma.Decimal(input.sellingPrice) }
            : {}),
          ...(input.discountPrice !== undefined
            ? {
                discountPrice:
                  input.discountPrice === null ? null : new Prisma.Decimal(input.discountPrice),
              }
            : {}),
          ...(input.lowStockThreshold !== undefined
            ? { lowStockThreshold: new Prisma.Decimal(input.lowStockThreshold) }
            : {}),
        },
        include: { barcodes: true },
      });

      if (priceChanged) {
        await tx.priceChangeLog.create({
          data: {
            variantId,
            oldPurchasePrice: existing.purchasePrice,
            newPurchasePrice: next.purchasePrice,
            oldSellingPrice: existing.sellingPrice,
            newSellingPrice: next.sellingPrice,
            oldDiscountPrice: existing.discountPrice,
            newDiscountPrice: next.discountPrice,
            changedByUserId: actorUserId,
            reason: input.priceChangeReason ?? 'Manual price update',
          },
        });
      }

      return next;
    });

    await AuditService.record({
      actorUserId,
      action: 'VARIANT_UPDATED',
      entityType: 'ProductVariant',
      entityId: variantId,
      beforeState: existing,
      afterState: updated,
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();

    return updated;
  },

  async bulkPriceUpdate(input: BulkPriceUpdateInput, actorUserId: string, ip?: string | null) {
    const updatedIds: string[] = [];

    await prisma.$transaction(async (tx) => {
      for (const item of input.items) {
        const variant = item.variantId
          ? await tx.productVariant.findUnique({ where: { id: item.variantId } })
          : item.sku
            ? await tx.productVariant.findUnique({ where: { sku: item.sku.toUpperCase() } })
            : null;

        if (!variant || variant.deletedAt) {
          throw new AppError(
            `Variant not found for ${item.variantId ?? item.sku ?? 'entry'}`,
            404,
            ErrorCodes.NOT_FOUND
          );
        }

        const next = await tx.productVariant.update({
          where: { id: variant.id },
          data: {
            ...(item.purchasePrice !== undefined
              ? { purchasePrice: new Prisma.Decimal(item.purchasePrice) }
              : {}),
            ...(item.sellingPrice !== undefined
              ? { sellingPrice: new Prisma.Decimal(item.sellingPrice) }
              : {}),
            ...(item.discountPrice !== undefined
              ? {
                  discountPrice:
                    item.discountPrice === null ? null : new Prisma.Decimal(item.discountPrice),
                }
              : {}),
          },
        });

        await tx.priceChangeLog.create({
          data: {
            variantId: variant.id,
            oldPurchasePrice: variant.purchasePrice,
            newPurchasePrice: next.purchasePrice,
            oldSellingPrice: variant.sellingPrice,
            newSellingPrice: next.sellingPrice,
            oldDiscountPrice: variant.discountPrice,
            newDiscountPrice: next.discountPrice,
            changedByUserId: actorUserId,
            reason: input.reason,
          },
        });

        updatedIds.push(variant.id);
      }
    });

    await AuditService.record({
      actorUserId,
      action: 'BULK_PRICE_UPDATE',
      entityType: 'ProductVariant',
      entityId: updatedIds[0] ?? 'bulk',
      metadata: { count: updatedIds.length, reason: input.reason },
      ipAddress: ip,
    });
    ResponseCache.invalidateCatalogAndInventory();

    return { updatedCount: updatedIds.length, updatedIds };
  },
};
