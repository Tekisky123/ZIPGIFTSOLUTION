import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface MobileCartItem {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  giftWrapRequired: boolean;
  giftWrapFee?: number;
  giftMessage?: string;
  customNameText?: string;
  imageUrl?: string;
}

interface MobileCartState {
  items: MobileCartItem[];
  appliedCouponCode: string | null;
  spinModalOpen: boolean;
  addItem: (item: MobileCartItem) => void;
  updateQty: (variantId: string, quantity: number) => void;
  toggleGiftWrap: (variantId: string) => void;
  removeItem: (variantId: string) => void;
  setAppliedCouponCode: (code: string | null) => void;
  setSpinModalOpen: (open: boolean) => void;
  clear: () => void;
}

export const useMobileCartStore = create<MobileCartState>()(
  persist(
    (set) => ({
      items: [],
      appliedCouponCode: null,
      spinModalOpen: false,
      addItem: (item) =>
        set((state) => {
          const existing = state.items.find((i) => i.variantId === item.variantId);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.variantId === item.variantId
                  ? {
                      ...i,
                      quantity: i.quantity + item.quantity,
                      giftMessage: item.giftMessage ?? i.giftMessage,
                      customNameText: item.customNameText ?? i.customNameText,
                      giftWrapRequired: item.giftWrapRequired || i.giftWrapRequired,
                      giftWrapFee: item.giftWrapFee ?? i.giftWrapFee,
                    }
                  : i,
              ),
            };
          }
          return { items: [...state.items, item] };
        }),
      updateQty: (variantId, quantity) =>
        set((state) => ({
          items:
            quantity <= 0
              ? state.items.filter((i) => i.variantId !== variantId)
              : state.items.map((i) => (i.variantId === variantId ? { ...i, quantity } : i)),
        })),
      toggleGiftWrap: (variantId) =>
        set((state) => ({
          items: state.items.map((i) =>
            i.variantId === variantId ? { ...i, giftWrapRequired: !i.giftWrapRequired } : i,
          ),
        })),
      removeItem: (variantId) =>
        set((state) => ({ items: state.items.filter((i) => i.variantId !== variantId) })),
      setAppliedCouponCode: (code) => set({ appliedCouponCode: code }),
      setSpinModalOpen: (open) => set({ spinModalOpen: open }),
      clear: () => set({ items: [], appliedCouponCode: null }),
    }),
    {
      name: 'gso_mobile_cart',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        items: state.items,
        appliedCouponCode: state.appliedCouponCode,
      }),
    },
  ),
);
