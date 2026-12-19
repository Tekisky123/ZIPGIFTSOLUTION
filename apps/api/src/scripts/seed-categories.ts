import { prisma } from '@gso/database';
import { slugify } from '@gso/shared';

try {
  process.loadEnvFile?.();
} catch {
  // Ignore when .env is absent and env vars are injected directly
}

interface MainCategorySpec {
  name: string;
  sortOrder: number;
  subcategories: string[];
}

const MAIN_CATEGORIES: MainCategorySpec[] = [
  {
    name: 'Wedding, Culture & Traditions',
    sortOrder: 5,
    subcategories: [
      'Aher & Kelvan Wedding Gifts',
      'Rukhvat & Bride-Groom Gifts',
      'Griha Pravesh & Vastu Gifts',
      'Haldi Kunku & Vaan Return Gifts',
      'Dohale Jevan & Barse Naming Gifts',
      'Munj & Sakharpuda Ceremony',
      'Gudi Padwa, Ganeshotsav & Diwali',
      'Raksha Bandhan & Bhau Beej Gifts',
    ],
  },
  {
    name: 'Bulk Orders & Corporate Gifting',
    sortOrder: 6,
    subcategories: [
      'Bulk Event & Function Return Gifts',
      'Corporate Welcome Kits & Hampers',
      'Client & Staff Appreciation Gifts',
      'Festival Bulk Gift Boxes',
      'Custom Logo Branded Merchandise',
      'Executive Desk & Pen Gift Sets',
    ],
  },
  {
    name: 'MR & Doctor Gifting',
    sortOrder: 7,
    subcategories: [
      'MR Bulk Doctor Gift Combos',
      'Clinic & Hospital Opening Gifts',
      'Doctor Desk Nameplates & Organisers',
      'Engraved Pens & Pad Holders',
      'Doctor Flasks, Mugs & Clinic Clocks',
      "Doctor's Day & CME Conference Gifts",
    ],
  },
  {
    name: 'Crockery & Kitchenware',
    sortOrder: 10,
    subcategories: [
      'Pudding Sets',
      'Lemon Sets',
      'Dinner Sets',
      'Mug & Cup Sets',
      'Tray Sets',
      'Candy Sets',
      'Dry Fruit Sets',
      'Water Coolers',
      'Hot Pot Sets',
      'Electric Kettles',
      'Bottles',
      'Kids Crockery Sets',
      'Glass Jugs',
      'Return Gift Glassware',
    ],
  },
  {
    name: 'Artificial Plants & Planters',
    sortOrder: 20,
    subcategories: [
      'Artificial Flowers',
      'Artificial Plants',
      'Ceramic Pots & Vases',
      'FRP Coated Pots',
      'Metal Pots & Vases',
      'Wooden Vases',
      'Baskets',
      'Glass Vases',
      'Bottle Palms',
    ],
  },
  {
    name: 'Home Decor',
    sortOrder: 30,
    subcategories: [
      'Paintings',
      'Fountains',
      'Wall Clocks',
      'Vases & Flowers',
      'Decorative Glass Items',
    ],
  },
  {
    name: 'Stationery & School Supplies',
    sortOrder: 40,
    subcategories: [
      'Compass Boxes',
      'Premium Pens',
      'Diaries with Pen Boxes',
      'Drawing Sets',
      'Notepads',
      'Files',
      'Colour Box Sets',
      'Geometry Box Sets',
      'Gift Wrapping Paper',
      'Greeting Cards',
      'Packaging Tape',
    ],
  },
  {
    name: 'Gifting Items',
    sortOrder: 50,
    subcategories: [
      'Toys',
      'Gift Hampers',
      'Mugs',
      'Keychains',
      'Greeting Cards',
      'Deo Gifts',
      'Perfumes',
      'Wallets',
      'Small Showpieces',
      'Jewellery Boxes',
      'Personalised Gifts',
      'Handbags',
      'Cosmetic Pouches',
      'Grooming Gift Sets',
      'Art & Craft Gifts',
      'Educational Toys',
      'Vases & Decorative Lamps',
    ],
  },
  {
    name: 'Personalised Printing & Gifts',
    sortOrder: 60,
    subcategories: [
      'Printed T-Shirts',
      'Printed Cups',
      'Printed Mugs',
      'Printed Bottles',
      'Printed Keychains',
      'Printed Pillows',
      'Mobile Covers',
      'Printed Garments',
      'Photo Lamps',
      'Photo Frames',
    ],
  },
  {
    name: 'Party & Celebration Decorations',
    sortOrder: 70,
    subcategories: [
      'Balloons',
      'Ribbons',
      'Rose Candle Holders',
      'Party Poppers',
      'Birthday Light Boards',
      'Birthday Sashes / Gowns',
      'Balloon Air Pumps',
      'Birthday Girl Stalls',
      'Anniversary Combos',
      'Baby Shower Decorations',
      'King & Queen Crowns',
      'Butterfly Wings',
      'Decoration Nets / Curtains',
    ],
  },
];

const OCCASION_COLLECTIONS: string[] = [
  'Birthday Gifts',
  'Anniversary Gifts',
  'Baby Gifts',
  'Gifts for Boys',
  'Gifts for Girls',
  'Gifts for Men',
  'Gifts for Women',
  'Couple Gifts',
  'Return Gifts',
  'Wedding Gifts',
  'Opening Ceremony Gifts',
  'Festival Gifts',
  'Corporate Gifts',
  'Aher & Kelvan Gifts',
  'Griha Pravesh Ceremony',
  'Dohale Jevan & Barse Gifts',
  'MR & Doctor Appreciation',
  'Bulk Function Orders',
];

const RESERVED_ROOT_SLUGS = new Set([
  ...MAIN_CATEGORIES.map((c) => slugify(c.name)),
  ...OCCASION_COLLECTIONS.map((name) => slugify(name)),
]);

async function seedCategories() {
  let createdMain = 0;
  let preservedMain = 0;
  let createdSub = 0;
  let preservedSub = 0;
  let createdOccasion = 0;
  let preservedOccasion = 0;

  for (const mainSpec of MAIN_CATEGORIES) {
    const mainSlug = slugify(mainSpec.name);
    let parent = await prisma.category.findFirst({
      where: {
        OR: [
          { slug: mainSlug },
          { name: { equals: mainSpec.name, mode: 'insensitive' }, parentId: null },
        ],
      },
    });

    if (!parent) {
      parent = await prisma.category.create({
        data: {
          name: mainSpec.name,
          slug: mainSlug,
          parentId: null,
          sortOrder: mainSpec.sortOrder,
          isActive: true,
        },
      });
      createdMain++;
    } else {
      parent = await prisma.category.update({
        where: { id: parent.id },
        data: {
          name: mainSpec.name,
          parentId: null,
          sortOrder: mainSpec.sortOrder,
          isActive: true,
          deletedAt: null,
        },
      });
      preservedMain++;
    }

    for (let i = 0; i < mainSpec.subcategories.length; i++) {
      const subName = mainSpec.subcategories[i]!;
      const subSortOrder = mainSpec.sortOrder * 100 + i + 1;
      const baseSlug = slugify(subName);
      const scopedSlug = `${slugify(mainSpec.name.split('&')[0]!)}-${baseSlug}`;

      // 1. Existing child already under this parent (idempotent re-run match)
      let sub = await prisma.category.findFirst({
        where: {
          parentId: parent.id,
          OR: [
            { name: { equals: subName, mode: 'insensitive' } },
            { slug: baseSlug },
            { slug: scopedSlug },
          ],
        },
      });

      // 2. Existing top-level non-reserved category matching this subcategory
      //    (e.g. Perfumes, Photo Frames, Gift Hampers, Personalised Gifts) — preserve ID & products!
      if (!sub && !RESERVED_ROOT_SLUGS.has(baseSlug)) {
        sub = await prisma.category.findFirst({
          where: {
            parentId: null,
            slug: baseSlug,
          },
        });
      }

      if (sub) {
        await prisma.category.update({
          where: { id: sub.id },
          data: {
            name: subName,
            parentId: parent.id,
            sortOrder: subSortOrder,
            isActive: true,
            deletedAt: null,
          },
        });
        preservedSub++;
      } else {
        const slugTaken = await prisma.category.findUnique({ where: { slug: baseSlug } });
        const finalSlug = slugTaken ? scopedSlug : baseSlug;
        await prisma.category.create({
          data: {
            name: subName,
            slug: finalSlug,
            parentId: parent.id,
            sortOrder: subSortOrder,
            isActive: true,
          },
        });
        createdSub++;
      }
    }
  }

  for (let i = 0; i < OCCASION_COLLECTIONS.length; i++) {
    const occName = OCCASION_COLLECTIONS[i]!;
    const occSlug = slugify(occName);
    const occSortOrder = 1000 + i + 1;

    const existing = await prisma.category.findFirst({
      where: {
        OR: [
          { slug: occSlug },
          { name: { equals: occName, mode: 'insensitive' }, parentId: null },
        ],
      },
    });

    if (existing) {
      await prisma.category.update({
        where: { id: existing.id },
        data: {
          name: occName,
          parentId: null,
          description: existing.description ?? 'Occasion-Based Collection',
          sortOrder: occSortOrder,
          isActive: true,
          deletedAt: null,
        },
      });
      preservedOccasion++;
    } else {
      await prisma.category.create({
        data: {
          name: occName,
          slug: occSlug,
          parentId: null,
          description: 'Occasion-Based Collection',
          sortOrder: occSortOrder,
          isActive: true,
        },
      });
      createdOccasion++;
    }
  }

  const totalActive = await prisma.category.count({ where: { deletedAt: null, isActive: true } });
  console.log(
    JSON.stringify(
      {
        mainCategories: { created: createdMain, preserved: preservedMain },
        subcategories: { created: createdSub, preservedOrLinked: preservedSub },
        occasionCollections: { created: createdOccasion, preserved: preservedOccasion },
        totalActiveCategories: totalActive,
      },
      null,
      2
    )
  );
}

seedCategories()
  .catch((err) => {
    console.error('Category seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
