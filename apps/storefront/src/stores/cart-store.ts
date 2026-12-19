import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface StorefrontCartItem {
  variantId: string;
  productName: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
  giftMessage?: string;
  customNameText?: string;
  customPhotoUrl?: string;
  giftWrapRequired: boolean;
}

interface CartState {
  items: StorefrontCartItem[];
  orderNotes: string;
  preferredScheduledDate: string;
  appliedCouponCode: string;
  addItem: (item: StorefrontCartItem) => void;
  updateQty: (index: number, quantity: number) => void;
  removeItem: (index: number) => void;
  setOrderNotes: (notes: string) => void;
  setPreferredScheduledDate: (date: string) => void;
  setAppliedCouponCode: (code: string) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      orderNotes: '',
      preferredScheduledDate: '',
      appliedCouponCode: '',
      addItem: (item) =>
        set((state) => ({
          items: [...state.items, item],
        })),
      updateQty: (index, quantity) =>
        set((state) => ({
          items: state.items
            .map((it, idx) => (idx === index ? { ...it, quantity } : it))
            .filter((it) => it.quantity > 0),
        })),
      removeItem: (index) =>
        set((state) => ({
          items: state.items.filter((_, idx) => idx !== index),
        })),
      setOrderNotes: (orderNotes) => set({ orderNotes }),
      setPreferredScheduledDate: (preferredScheduledDate) => set({ preferredScheduledDate }),
      setAppliedCouponCode: (appliedCouponCode) =>
        set({ appliedCouponCode: appliedCouponCode.trim().toUpperCase() }),
      clearCart: () =>
        set({ items: [], orderNotes: '', preferredScheduledDate: '', appliedCouponCode: '' }),
    }),
    { name: 'gso-storefront-cart' }
  )
);
