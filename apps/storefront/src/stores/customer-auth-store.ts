import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface CustomerUser {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
}

interface CustomerAuthState {
  accessToken: string | null;
  user: CustomerUser | null;
  setSession: (accessToken: string, user: CustomerUser) => void;
  setAccessToken: (accessToken: string) => void;
  clearSession: () => void;
}

export const useCustomerAuthStore = create<CustomerAuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      setSession: (accessToken, user) => set({ accessToken, user }),
      setAccessToken: (accessToken) => set({ accessToken }),
      clearSession: () => set({ accessToken: null, user: null }),
    }),
    { name: 'gso-storefront-auth' }
  )
);
