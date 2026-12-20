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
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  addItem: (item: StorefrontCartItem) => void;
  updateQty: (index: number, quantity: number) => void;
  toggleGiftWrap: (index: number) => void;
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
      hasHydrated: false,
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      addItem: (item) =>
        set((state) => {
          const safeQty = Math.max(1, Math.floor(item.quantity || 1));
          const matchIdx = state.items.findIndex(
            (existing) =>
              existing.variantId === item.variantId &&
              existing.giftWrapRequired === item.giftWrapRequired &&
              (existing.giftMessage ?? '') === (item.giftMessage ?? '') &&
              (existing.customNameText ?? '') === (item.customNameText ?? '') &&
              (existing.customPhotoUrl ?? '') === (item.customPhotoUrl ?? ''),
          );
          if (matchIdx >= 0) {
            return {
              items: state.items.map((it, idx) =>
                idx === matchIdx ? { ...it, quantity: it.quantity + safeQty } : it,
              ),
            };
          }
          return {
            items: [...state.items, { ...item, quantity: safeQty }],
          };
        }),
      updateQty: (index, quantity) =>
        set((state) => {
          const nextItems = state.items
            .map((it, idx) =>
              idx === index ? { ...it, quantity: Math.max(0, Math.floor(quantity)) } : it,
            )
            .filter((it) => it.quantity > 0);
          return {
            items: nextItems,
            ...(nextItems.length === 0 ? { orderNotes: '', preferredScheduledDate: '' } : {}),
          };
        }),
      toggleGiftWrap: (index) =>
        set((state) => ({
          items: state.items.map((it, idx) =>
            idx === index ? { ...it, giftWrapRequired: !it.giftWrapRequired } : it,
          ),
        })),
      removeItem: (index) =>
        set((state) => {
          const nextItems = state.items.filter((_, idx) => idx !== index);
          return {
            items: nextItems,
            ...(nextItems.length === 0 ? { orderNotes: '', preferredScheduledDate: '' } : {}),
          };
        }),
      setOrderNotes: (orderNotes) => set({ orderNotes }),
      setPreferredScheduledDate: (preferredScheduledDate) => set({ preferredScheduledDate }),
      setAppliedCouponCode: (appliedCouponCode) =>
        set({ appliedCouponCode: appliedCouponCode.trim().toUpperCase() }),
      clearCart: () =>
        set({ items: [], orderNotes: '', preferredScheduledDate: '', appliedCouponCode: '' }),
    }),
    {
      name: 'gso-storefront-cart',
      partialize: (state) => ({
        items: state.items,
        orderNotes: state.orderNotes,
        preferredScheduledDate: state.preferredScheduledDate,
        appliedCouponCode: state.appliedCouponCode,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.setHasHydrated(true);
        } else if (typeof window !== 'undefined') {
          queueMicrotask(() => useCartStore.setState({ hasHydrated: true }));
        }
      },
    },
  )
);
