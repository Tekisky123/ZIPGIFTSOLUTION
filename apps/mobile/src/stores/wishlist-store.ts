import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mobileApiFetch } from '../lib/api';
import { useMobileAuthStore } from './auth-store';

interface MobileWishlistState {
  variantIds: string[];
  syncFromServer: () => Promise<void>;
  toggle: (variantId: string) => Promise<void>;
}

export const useMobileWishlistStore = create<MobileWishlistState>()(
  persist(
    (set, get) => ({
      variantIds: [],
      syncFromServer: async () => {
        if (!useMobileAuthStore.getState().accessToken) return;
        try {
          const res = await mobileApiFetch<Array<{ variantId: string }>>('/storefront/wishlist');
          if (res.success && res.data) {
            set({ variantIds: res.data.map((w) => w.variantId) });
          }
        } catch {
          // Ignore network error
        }
      },
      toggle: async (variantId) => {
        const current = get().variantIds;
        const exists = current.includes(variantId);
        set({
          variantIds: exists
            ? current.filter((id) => id !== variantId)
            : [...current, variantId],
        });
        if (useMobileAuthStore.getState().accessToken) {
          try {
            await mobileApiFetch(`/storefront/wishlist/${variantId}`, { method: 'POST' });
          } catch {
            // Keep optimistic local wishlist state
          }
        }
      },
    }),
    {
      name: 'gso_mobile_wishlist',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
