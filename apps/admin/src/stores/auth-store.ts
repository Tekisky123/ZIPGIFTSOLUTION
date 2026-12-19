import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  userType: 'STAFF' | 'CUSTOMER';
  roles: Array<{ roleCode: string; branchId: string | null }>;
  permissions: string[];
  isGlobalAccess?: boolean;
}

interface AdminAuthState {
  accessToken: string | null;
  user: AuthUser | null;
  activeBranchId: string;
  setSession: (accessToken: string, user: AuthUser) => void;
  setAccessToken: (accessToken: string) => void;
  setActiveBranchId: (branchId: string) => void;
  clearSession: () => void;
}

export const useAdminAuthStore = create<AdminAuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      activeBranchId: 'ALL',
      setSession: (accessToken, user) =>
        set({
          accessToken,
          user,
          activeBranchId: user.isGlobalAccess
            ? 'ALL'
            : (user.roles.find((r) => r.branchId)?.branchId ?? 'ALL'),
        }),
      setAccessToken: (accessToken) => set({ accessToken }),
      setActiveBranchId: (activeBranchId) => set({ activeBranchId }),
      clearSession: () => set({ accessToken: null, user: null, activeBranchId: 'ALL' }),
    }),
    { name: 'gso-admin-auth' }
  )
);
