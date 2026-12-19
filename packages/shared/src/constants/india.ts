export interface IndianStateInfo {
  code: string;
  name: string;
}

export const INDIAN_STATES: IndianStateInfo[] = [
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

export const DEFAULT_BRANCH_CONFIG = {
  CODE: 'NND01',
  NAME: 'GiftSolutionOnline — Nanded Main Store',
  CITY: 'Nanded',
  STATE: 'Maharashtra',
  STATE_CODE: '27',
  COUNTRY: 'IN',
  TIMEZONE: 'Asia/Kolkata',
  CURRENCY: 'INR',
} as const;

export const INITIAL_GIFT_CATEGORIES = [
  { name: 'Birthday Gifts', slug: 'birthday-gifts' },
  { name: 'Anniversary Gifts', slug: 'anniversary-gifts' },
  { name: 'Wedding Gifts', slug: 'wedding-gifts' },
  { name: 'Corporate Gifts', slug: 'corporate-gifts' },
  { name: 'Personalised Gifts', slug: 'personalised-gifts' },
  { name: 'Teddy Bears', slug: 'teddy-bears' },
  { name: 'Watches', slug: 'watches' },
  { name: 'Perfumes', slug: 'perfumes' },
  { name: 'Gift Hampers', slug: 'gift-hampers' },
  { name: 'Photo Frames', slug: 'photo-frames' },
  { name: 'Decorative Items', slug: 'decorative-items' },
  { name: 'Return Gifts', slug: 'return-gifts' },
  { name: 'Festival Gifts', slug: 'festival-gifts' },
] as const;
