import crypto from 'node:crypto';
import { prisma, Prisma, type RoleCode } from '@gso/database';
import { DEFAULT_BRANCH_CONFIG, generateEan13, ROLES } from '@gso/shared';
import { hashPassword } from '../modules/auth/auth.crypto.js';

try {
  process.loadEnvFile?.();
} catch {
  // Ignore when .env is absent and env vars are injected directly
}

interface DemoUserSpec {
  email: string;
  phone: string;
  fullName: string;
  password: string;
  userType: 'STAFF' | 'CUSTOMER';
  roleCode: RoleCode;
  branchScoped: boolean;
}

const DEMO_USERS: DemoUserSpec[] = [
  {
    email: 'owner@giftsolutiononline.com',
    phone: '+919800000001',
    fullName: 'Aarav Deshmukh (Owner)',
    password: 'Owner@12345',
    userType: 'STAFF',
    roleCode: ROLES.OWNER,
    branchScoped: false,
  },
  {
    email: 'manager@giftsolutiononline.com',
    phone: '+919800000002',
    fullName: 'Sneha Kulkarni (Nanded Manager)',
    password: 'Manager@12345',
    userType: 'STAFF',
    roleCode: ROLES.MANAGER,
    branchScoped: true,
  },
  {
    email: 'cashier@giftsolutiononline.com',
    phone: '+919800000003',
    fullName: 'Rohan Patil (POS Cashier)',
    password: 'Cashier@12345',
    userType: 'STAFF',
    roleCode: ROLES.SALES_STAFF,
    branchScoped: true,
  },
  {
    email: 'inventory@giftsolutiononline.com',
    phone: '+919800000004',
    fullName: 'Vikram Joshi (Inventory Staff)',
    password: 'Inventory@12345',
    userType: 'STAFF',
    roleCode: ROLES.INVENTORY_STAFF,
    branchScoped: true,
  },
  {
    email: 'packing@giftsolutiononline.com',
    phone: '+919800000005',
    fullName: 'Neha Shinde (Packing Staff)',
    password: 'Packing@12345',
    userType: 'STAFF',
    roleCode: ROLES.PACKING_STAFF,
    branchScoped: true,
  },
  {
    email: 'priya@example.com',
    phone: '+919800000006',
    fullName: 'Priya Sharma (Customer)',
    password: 'Customer@12345',
    userType: 'CUSTOMER',
    roleCode: ROLES.CUSTOMER,
    branchScoped: false,
  },
];

async function runDemoSeed() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== 'true') {
    throw new Error('Refusing to run demo seed in production unless ALLOW_DEMO_SEED=true');
  }

  console.log('Seeding GiftSolutionOnline test users & sample retail data...');

  const branch = await prisma.branch.findUnique({
    where: { code: DEFAULT_BRANCH_CONFIG.CODE },
    include: {
      warehouses: { where: { isPrimaryForBranch: true }, take: 1 },
      cashRegisters: { take: 1 },
    },
  });

  if (!branch || !branch.warehouses[0]) {
    throw new Error('Default Nanded branch not found. Run `pnpm db:seed` first.');
  }

  const warehouse = branch.warehouses[0];

  // 1. Seed Demo Users across all roles
  const userIdsByEmail = new Map<string, string>();
  for (const spec of DEMO_USERS) {
    const role = await prisma.role.findUniqueOrThrow({ where: { code: spec.roleCode } });
    const passwordHash = await hashPassword(spec.password);

    const user = await prisma.user.upsert({
      where: { email: spec.email },
      update: { fullName: spec.fullName, phone: spec.phone, passwordHash, isActive: true },
      create: {
        email: spec.email,
        phone: spec.phone,
        fullName: spec.fullName,
        passwordHash,
        userType: spec.userType,
        isActive: true,
      },
    });
    userIdsByEmail.set(spec.email, user.id);

    const assignedBranchId = spec.branchScoped ? branch.id : null;
    const existingRole = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId: role.id, branchId: assignedBranchId },
    });
    if (!existingRole) {
      await prisma.userRole.create({
        data: { userId: user.id, roleId: role.id, branchId: assignedBranchId },
      });
    }

    if (spec.userType === 'CUSTOMER') {
      const existingProfile = await prisma.customerProfile.findUnique({
        where: { userId: user.id },
      });
      const profile =
        existingProfile ??
        (await prisma.customerProfile.create({
          data: {
            userId: user.id,
            fullName: spec.fullName,
            phone: spec.phone,
            email: spec.email,
          },
        }));

      const remCount = await prisma.reminderEvent.count({ where: { customerId: profile.id } });
      if (remCount === 0) {
        await prisma.reminderEvent.create({
          data: {
            customerId: profile.id,
            eventType: 'BIRTHDAY',
            personName: 'Ananya Sharma',
            eventDate: new Date('1998-12-20'),
            remindDaysBefore: 3,
          },
        });
      }
    }
  }

  const ownerUserId = userIdsByEmail.get('owner@giftsolutiononline.com')!;

  // 2. Seed Sample Suppliers
  await prisma.supplier.upsert({
    where: { code: 'SUP-MUM-01' },
    update: {},
    create: {
      code: 'SUP-MUM-01',
      name: 'Mumbai Celebration Wholesalers',
      contactPerson: 'Rajesh Mehta',
      phone: '+919822001122',
      email: 'sales@mumbaiwholesalers.in',
      gstin: '27AABCU9603R1ZM',
      paymentTermsDays: 15,
    },
  });

  await prisma.supplier.upsert({
    where: { code: 'SUP-PUN-02' },
    update: {},
    create: {
      code: 'SUP-PUN-02',
      name: 'Pune Plush & Personalised Crafts',
      contactPerson: 'Kavita Deshpande',
      phone: '+919822003344',
      email: 'orders@puneplush.in',
      gstin: '27AADCP4412K1Z9',
      paymentTermsDays: 30,
    },
  });

  // 3. Seed Sample Gift Products, Variants, Barcodes & Opening Stock
  const gst18 = await prisma.gstTaxSlab.findFirstOrThrow({ where: { ratePercent: new Prisma.Decimal(18) } });
  const gst12 = await prisma.gstTaxSlab.findFirstOrThrow({ where: { ratePercent: new Prisma.Decimal(12) } });

  const sampleProducts = [
    {
      slug: 'giant-love-teddy-bear-3ft',
      name: 'Giant Love Teddy Bear (3 Ft)',
      categorySlug: 'teddy-bears',
      gstSlabId: gst12.id,
      isCustomizable: false,
      sku: 'TED-GNT-RED-3FT',
      barcode: generateEan13(100000101),
      variantName: 'Crimson Red / 3 Ft',
      purchasePrice: 550,
      mrp: 1499,
      sellingPrice: 1199,
      openingQty: 24,
    },
    {
      slug: 'personalised-led-wooden-photo-frame',
      name: 'Personalised LED Wooden Photo Frame',
      categorySlug: 'photo-frames',
      gstSlabId: gst18.id,
      isCustomizable: true,
      sku: 'FRM-LED-WAL-8X12',
      barcode: generateEan13(100000102),
      variantName: 'Walnut / 8x12 Inch',
      purchasePrice: 320,
      mrp: 999,
      sellingPrice: 799,
      openingQty: 30,
    },
    {
      slug: 'royal-couples-analog-watch-gift-box',
      name: 'Royal Couple Analog Watch Gift Box',
      categorySlug: 'watches',
      gstSlabId: gst18.id,
      isCustomizable: false,
      sku: 'WTC-CPL-GLD-SET',
      barcode: generateEan13(100000103),
      variantName: 'Rose Gold Couple Set',
      purchasePrice: 1150,
      mrp: 2999,
      sellingPrice: 2499,
      openingQty: 14,
    },
    {
      slug: 'oud-signature-luxury-perfume-100ml',
      name: 'Oud Signature Luxury Perfume (100 ml)',
      categorySlug: 'perfumes',
      gstSlabId: gst18.id,
      isCustomizable: false,
      sku: 'PRF-OUD-100ML',
      barcode: generateEan13(100000104),
      variantName: '100 ml Eau De Parfum',
      purchasePrice: 480,
      mrp: 1299,
      sellingPrice: 999,
      openingQty: 20,
    },
    {
      slug: 'grand-birthday-celebration-hamper',
      name: 'Grand Birthday Celebration Hamper',
      categorySlug: 'birthday-gifts',
      gstSlabId: gst18.id,
      isCustomizable: true,
      sku: 'HMP-BDY-DLX-01',
      barcode: generateEan13(100000105),
      variantName: 'Deluxe Box + Greeting Card',
      purchasePrice: 700,
      mrp: 1899,
      sellingPrice: 1599,
      openingQty: 18,
    },
    {
      slug: 'engraved-anniversary-crystal-keepsake',
      name: 'Engraved Anniversary Crystal Keepsake',
      categorySlug: 'anniversary-gifts',
      gstSlabId: gst18.id,
      isCustomizable: true,
      sku: 'ANN-CRY-HRT-01',
      barcode: generateEan13(100000106),
      variantName: 'Heart Crystal with LED Base',
      purchasePrice: 410,
      mrp: 1199,
      sellingPrice: 949,
      openingQty: 16,
    },
  ];

  for (const item of sampleProducts) {
    const existingProduct = await prisma.product.findUnique({ where: { slug: item.slug } });
    if (existingProduct) continue;

    const category = await prisma.category.findUniqueOrThrow({
      where: { slug: item.categorySlug },
    });

    const product = await prisma.product.create({
      data: {
        categoryId: category.id,
        gstSlabId: item.gstSlabId,
        name: item.name,
        slug: item.slug,
        shortDescription: `Curated ${item.name} from GiftSolutionOnline Nanded.`,
        status: 'ACTIVE',
        isCustomizable: item.isCustomizable,
        customizationConfig: item.isCustomizable
          ? { allowMessage: true, allowCustomName: true, allowPhotoUpload: true, giftWrapFee: 49 }
          : undefined,
        isTaxInclusive: true,
      },
    });

    const variant = await prisma.productVariant.create({
      data: {
        productId: product.id,
        sku: item.sku,
        variantName: item.variantName,
        purchasePrice: new Prisma.Decimal(item.purchasePrice),
        mrp: new Prisma.Decimal(item.mrp),
        sellingPrice: new Prisma.Decimal(item.sellingPrice),
      },
    });

    await prisma.barcode.create({
      data: {
        variantId: variant.id,
        barcode: item.barcode,
        format: 'EAN13',
        isPrimary: true,
      },
    });

    await prisma.inventoryBalance.create({
      data: {
        branchId: branch.id,
        warehouseId: warehouse.id,
        variantId: variant.id,
        onHandQty: new Prisma.Decimal(item.openingQty),
        reservedQty: new Prisma.Decimal(0),
        damagedQty: new Prisma.Decimal(0),
        availableQty: new Prisma.Decimal(item.openingQty),
        avgLandedCost: new Prisma.Decimal(item.purchasePrice),
      },
    });

    await prisma.stockTransaction.create({
      data: {
        branchId: branch.id,
        warehouseId: warehouse.id,
        variantId: variant.id,
        transactionType: 'OPENING_STOCK',
        quantityDelta: new Prisma.Decimal(item.openingQty),
        previousOnHand: new Prisma.Decimal(0),
        newOnHand: new Prisma.Decimal(item.openingQty),
        previousReserved: new Prisma.Decimal(0),
        newReserved: new Prisma.Decimal(0),
        unitCost: new Prisma.Decimal(item.purchasePrice),
        referenceType: 'OPENING_STOCK',
        referenceId: crypto.randomUUID(),
        referenceCode: 'DEMO-OPEN-01',
        notes: 'Sample opening stock for Nanded flagship store',
        createdByUserId: ownerUserId,
      },
    });
  }

  // 4. Seed Sample Operating Expense
  const packagingCat = await prisma.expenseCategory.findUnique({ where: { code: 'PACKAGING' } });
  if (packagingCat) {
    await prisma.expense.upsert({
      where: { expenseNumber: 'EXP-DEMO-001' },
      update: {},
      create: {
        expenseNumber: 'EXP-DEMO-001',
        branchId: branch.id,
        categoryId: packagingCat.id,
        amount: new Prisma.Decimal(1250),
        gstInputAmount: new Prisma.Decimal(190.68),
        paymentMethod: 'UPI',
        vendorName: 'Nanded Ribbons & Boxes',
        incurredDate: new Date(),
        notes: 'Premium gift wrapping sheets and satin ribbons',
        createdByUserId: ownerUserId,
        approvedByUserId: ownerUserId,
      },
    });
  }

  console.log('Demo users & sample retail data seeded successfully.');
}

runDemoSeed()
  .catch((err) => {
    console.error('Demo seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
