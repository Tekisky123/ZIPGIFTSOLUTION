import { PrismaClient } from '@prisma/client';
import {
  DEFAULT_BRANCH_CONFIG,
  INITIAL_GIFT_CATEGORIES,
  PERMISSIONS,
  ROLE_PERMISSIONS_MAP,
  ROLES,
  type RoleCode,
} from '@gso/shared';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding GiftSolutionOnline database...');

  // 1. Seed Permissions
  for (const code of Object.values(PERMISSIONS)) {
    const [moduleName] = code.split(':');
    await prisma.permission.upsert({
      where: { code },
      update: { module: moduleName ?? 'general' },
      create: {
        code,
        module: moduleName ?? 'general',
        description: `Permission for ${code}`,
      },
    });
  }

  // 2. Seed Roles & RolePermissions
  const roleEntries: Array<{ code: RoleCode; name: string; description: string }> = [
    { code: ROLES.SUPER_ADMIN, name: 'Super Admin', description: 'Full platform & infrastructure administration' },
    { code: ROLES.OWNER, name: 'Owner', description: 'Complete business & financial access across all branches' },
    { code: ROLES.MANAGER, name: 'Branch Manager', description: 'Branch operations, approvals, refunds & inventory' },
    { code: ROLES.SALES_STAFF, name: 'Sales Staff', description: 'POS billing & cash session operations' },
    { code: ROLES.INVENTORY_STAFF, name: 'Inventory Staff', description: 'Stock receipts, counts, transfers & barcodes' },
    { code: ROLES.PACKING_STAFF, name: 'Packing Staff', description: 'Online order packing & courier dispatch' },
    { code: ROLES.CUSTOMER, name: 'Customer', description: 'E-commerce storefront customer account' },
  ];

  for (const entry of roleEntries) {
    const role = await prisma.role.upsert({
      where: { code: entry.code },
      update: { name: entry.name, description: entry.description },
      create: {
        code: entry.code,
        name: entry.name,
        description: entry.description,
        isSystem: true,
      },
    });

    const permCodes = ROLE_PERMISSIONS_MAP[entry.code];
    for (const permCode of permCodes) {
      const perm = await prisma.permission.findUnique({ where: { code: permCode } });
      if (perm) {
        await prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: perm.id,
            },
          },
          update: {},
          create: {
            roleId: role.id,
            permissionId: perm.id,
          },
        });
      }
    }
  }

  // 3. Seed Initial Nanded Branch, Warehouses & Cash Register
  const nandedBranch = await prisma.branch.upsert({
    where: { code: DEFAULT_BRANCH_CONFIG.CODE },
    update: {},
    create: {
      code: DEFAULT_BRANCH_CONFIG.CODE,
      name: DEFAULT_BRANCH_CONFIG.NAME,
      type: 'HYBRID',
      addressLine1: 'Vazirabad Main Road, Nanded',
      city: DEFAULT_BRANCH_CONFIG.CITY,
      state: DEFAULT_BRANCH_CONFIG.STATE,
      stateCode: DEFAULT_BRANCH_CONFIG.STATE_CODE,
      pincode: '431601',
      country: DEFAULT_BRANCH_CONFIG.COUNTRY,
      phone: '+919999999999',
      email: 'nanded@giftsolutiononline.com',
      timezone: DEFAULT_BRANCH_CONFIG.TIMEZONE,
      currency: DEFAULT_BRANCH_CONFIG.CURRENCY,
      isDefault: true,
      isActive: true,
    },
  });

  await prisma.warehouse.upsert({
    where: { branchId_code: { branchId: nandedBranch.id, code: 'NND01-SHOP' } },
    update: {},
    create: {
      branchId: nandedBranch.id,
      code: 'NND01-SHOP',
      name: 'Nanded Retail Shop Floor',
      isPrimaryForBranch: true,
      isDamagedBin: false,
    },
  });

  await prisma.warehouse.upsert({
    where: { branchId_code: { branchId: nandedBranch.id, code: 'NND01-BACK' } },
    update: {},
    create: {
      branchId: nandedBranch.id,
      code: 'NND01-BACK',
      name: 'Nanded Backroom Storage',
      isPrimaryForBranch: false,
      isDamagedBin: false,
    },
  });

  await prisma.cashRegister.upsert({
    where: { branchId_code: { branchId: nandedBranch.id, code: 'NND01-REG01' } },
    update: {},
    create: {
      branchId: nandedBranch.id,
      code: 'NND01-REG01',
      name: 'Main Counter Register 1',
      isActive: true,
    },
  });

  // 4. Seed Standard Indian GST Slabs
  const gstSlabs = [
    { name: 'GST 0% (Exempt)', hsnCode: '0000', ratePercent: '0.00' },
    { name: 'GST 5%', hsnCode: '9503', ratePercent: '5.00' },
    { name: 'GST 12%', hsnCode: '4911', ratePercent: '12.00' },
    { name: 'GST 18%', hsnCode: '3926', ratePercent: '18.00' },
    { name: 'GST 28%', hsnCode: '3303', ratePercent: '28.00' },
  ];

  for (const slab of gstSlabs) {
    await prisma.gstTaxSlab.upsert({
      where: { name: slab.name },
      update: { hsnCode: slab.hsnCode, ratePercent: slab.ratePercent },
      create: slab,
    });
  }

  // 5. Seed Initial 13 Gift Categories
  for (let i = 0; i < INITIAL_GIFT_CATEGORIES.length; i++) {
    const cat = INITIAL_GIFT_CATEGORIES[i]!;
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, sortOrder: i + 1 },
      create: {
        name: cat.name,
        slug: cat.slug,
        sortOrder: i + 1,
        isActive: true,
      },
    });
  }

  // 6. Seed Default Expense Categories
  const expenseCategories = [
    { code: 'RENT', name: 'Shop & Warehouse Rent' },
    { code: 'UTILITIES', name: 'Electricity & Internet' },
    { code: 'PACKAGING', name: 'Gift Wrapping & Packaging Supplies' },
    { code: 'SALARIES', name: 'Staff Salaries & Wages' },
    { code: 'LOGISTICS', name: 'Local Transport & Courier' },
    { code: 'MARKETING', name: 'Advertising & Promotions' },
  ];

  for (const expCat of expenseCategories) {
    await prisma.expenseCategory.upsert({
      where: { code: expCat.code },
      update: { name: expCat.name },
      create: expCat,
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
