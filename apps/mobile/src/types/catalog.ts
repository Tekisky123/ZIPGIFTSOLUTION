export interface MobileCategory {
  id: string;
  name: string;
  slug: string;
  imageUrl?: string | null;
  parentId?: string | null;
  description?: string | null;
  parent?: { id: string; name: string; slug: string } | null;
}

export interface MobileProductVariant {
  id: string;
  sku: string;
  variantName: string;
  color?: string | null;
  size?: string | null;
  sellingPrice: string;
  discountPrice: string | null;
  mrp: string;
  inventoryBalances?: Array<{ availableQty: string | number }>;
}

export interface MobileProductCustomizationConfig {
  allowMessage?: boolean;
  maxMessageChars?: number;
  allowCustomName?: boolean;
  allowPhotoUpload?: boolean;
  giftWrapFee?: number;
}

export interface MobileProduct {
  id: string;
  name: string;
  slug: string;
  shortDescription?: string | null;
  description?: string | null;
  isCustomizable: boolean;
  customizationConfig?: MobileProductCustomizationConfig | null;
  category: { id: string; name: string; slug?: string };
  gstSlab?: { name: string; ratePercent: string; hsnCode?: string };
  images: Array<{ url: string; altText?: string | null }>;
  variants: MobileProductVariant[];
}

export interface MobileProductReview {
  id: string;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  authorName: string;
  createdAt: string;
}

export interface MobileProductDetailResponse {
  product: MobileProduct;
  recommendations?: MobileProduct[];
  reviews?: MobileProductReview[];
  reviewSummary?: {
    averageRating: number;
    reviewCount: number;
  };
}

export interface IndianStateOption {
  code: string;
  name: string;
}

export const MOBILE_INDIAN_STATES: IndianStateOption[] = [
  { code: '27', name: 'Maharashtra' },
  { code: '29', name: 'Karnataka' },
  { code: '36', name: 'Telangana' },
  { code: '24', name: 'Gujarat' },
  { code: '07', name: 'Delhi' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '19', name: 'West Bengal' },
  { code: '08', name: 'Rajasthan' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '32', name: 'Kerala' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '06', name: 'Haryana' },
  { code: '03', name: 'Punjab' },
  { code: '30', name: 'Goa' },
];

export function getProductAvailableQty(product: MobileProduct): number {
  return (product.variants ?? []).reduce(
    (sum, variant) =>
      sum +
      (variant.inventoryBalances ?? []).reduce((s, b) => s + Number(b.availableQty), 0),
    0,
  );
}
