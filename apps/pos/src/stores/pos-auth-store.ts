import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface PosUser {
  id: string;
  fullName: string;
  email: string | null;
  roles: Array<{ roleCode: string; branchId: string | null }>;
  permissions: string[];
}

interface PosAuthState {
  accessToken: string | null;
  user: PosUser | null;
  setSession: (accessToken: string, user: PosUser) => void;
  setAccessToken: (accessToken: string) => void;
  clearSession: () => void;
}

export const usePosAuthStore = create<PosAuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      setSession: (accessToken, user) => set({ accessToken, user }),
      setAccessToken: (accessToken) => set({ accessToken }),
      clearSession: () => set({ accessToken: null, user: null }),
    }),
    { name: 'gso-pos-auth' }
  )
);
