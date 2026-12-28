import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

export interface MobileCustomerRole {
  roleCode: string;
  branchId: string | null;
}

export interface MobileCustomerUser {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  userType: 'STAFF' | 'CUSTOMER';
  roles: MobileCustomerRole[];
  permissions: string[];
}

const DEFAULT_API_BASE =
  process.env.EXPO_PUBLIC_API_URL || 'https://api-gamma-nine-92.vercel.app/api/v1';

const SECURE_REFRESH_KEY = 'gso_mobile_refresh_token';
const STORAGE_USER_KEY = 'gso_mobile_user';
const STORAGE_API_KEY = 'gso_mobile_api_base';

async function saveRefreshSecurely(token: string | null) {
  if (Platform.OS === 'web') {
    if (token) {
      await AsyncStorage.setItem(SECURE_REFRESH_KEY, token);
    } else {
      await AsyncStorage.removeItem(SECURE_REFRESH_KEY);
    }
    return;
  }
  if (token) {
    await SecureStore.setItemAsync(SECURE_REFRESH_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(SECURE_REFRESH_KEY);
  }
}

async function readRefreshSecurely(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return AsyncStorage.getItem(SECURE_REFRESH_KEY);
  }
  return SecureStore.getItemAsync(SECURE_REFRESH_KEY);
}

interface MobileAuthState {
  hydrated: boolean;
  accessToken: string | null;
  refreshToken: string | null;
  user: MobileCustomerUser | null;
  apiBaseUrl: string;
  hydrate: () => Promise<void>;
  setSession: (payload: {
    accessToken: string;
    refreshToken?: string;
    user: MobileCustomerUser;
  }) => Promise<void>;
  setTokens: (accessToken: string, refreshToken?: string) => Promise<void>;
  updateUserProfile: (patch: Partial<MobileCustomerUser>) => Promise<void>;
  setApiBaseUrl: (url: string) => Promise<void>;
  clearSession: () => Promise<void>;
  logout: () => Promise<void>;
}

export const useMobileAuthStore = create<MobileAuthState>((set, get) => ({
  hydrated: false,
  accessToken: null,
  refreshToken: null,
  user: null,
  apiBaseUrl: DEFAULT_API_BASE,

  hydrate: async () => {
    try {
      const [storedUser, storedRefresh, storedApi] = await Promise.all([
        AsyncStorage.getItem(STORAGE_USER_KEY),
        readRefreshSecurely(),
        AsyncStorage.getItem(STORAGE_API_KEY),
      ]);

      let parsedUser: MobileCustomerUser | null = null;
      if (storedUser) {
        try {
          parsedUser = JSON.parse(storedUser) as MobileCustomerUser;
        } catch {
          await AsyncStorage.removeItem(STORAGE_USER_KEY);
        }
      }

      const trimmedStoredApi = storedApi?.trim();
      const isReleaseBuild = (globalThis as { __DEV__?: boolean }).__DEV__ === false;
      const isLocalLoopback = Boolean(
        trimmedStoredApi && /^http:\/\/(?:10\.0\.2\.2|localhost|127\.0\.0\.1):/.test(trimmedStoredApi),
      );
      const apiBaseUrl =
        trimmedStoredApi && !(isReleaseBuild && isLocalLoopback)
          ? trimmedStoredApi
          : DEFAULT_API_BASE;
      set({
        hydrated: true,
        user: parsedUser,
        refreshToken: storedRefresh,
        apiBaseUrl,
      });

      if (storedRefresh) {
        try {
          const res = await fetch(`${apiBaseUrl}/auth/refresh`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Client-Platform': 'mobile',
            },
            body: JSON.stringify({
              portal: parsedUser?.userType === 'STAFF' ? 'ADMIN' : 'STOREFRONT',
              refreshToken: storedRefresh,
            }),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              success: boolean;
              data?: { accessToken: string; refreshToken?: string };
            };
            if (json.success && json.data?.accessToken) {
              await saveRefreshSecurely(json.data.refreshToken ?? storedRefresh);
              set({
                accessToken: json.data.accessToken,
                refreshToken: json.data.refreshToken ?? storedRefresh,
              });
            }
          } else if (res.status === 401 || res.status === 403) {
            await Promise.all([
              AsyncStorage.removeItem(STORAGE_USER_KEY),
              saveRefreshSecurely(null),
            ]);
            set({ user: null, accessToken: null, refreshToken: null });
          }
        } catch {
          // Offline or API unreachable during launch — keep cached profile until online
        }
      }
    } catch {
      set({ hydrated: true });
    }
  },

  setSession: async ({ accessToken, refreshToken, user }) => {
    await Promise.all([
      AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user)),
      saveRefreshSecurely(refreshToken ?? null),
    ]);
    set({
      accessToken,
      refreshToken: refreshToken ?? null,
      user,
    });
  },

  setTokens: async (accessToken, refreshToken) => {
    if (refreshToken !== undefined) {
      await saveRefreshSecurely(refreshToken);
    }
    set((s) => ({
      accessToken,
      refreshToken: refreshToken ?? s.refreshToken,
    }));
  },

  updateUserProfile: async (patch) => {
    const current = get().user;
    if (!current) return;
    const next = { ...current, ...patch };
    await AsyncStorage.setItem(STORAGE_USER_KEY, JSON.stringify(next));
    set({ user: next });
  },

  setApiBaseUrl: async (url) => {
    const cleaned = url.trim().replace(/\/+$/, '') || DEFAULT_API_BASE;
    await AsyncStorage.setItem(STORAGE_API_KEY, cleaned);
    set({ apiBaseUrl: cleaned });
  },

  clearSession: async () => {
    await Promise.all([
      AsyncStorage.removeItem(STORAGE_USER_KEY),
      AsyncStorage.removeItem('gso_mobile_last_address'),
      saveRefreshSecurely(null),
    ]);
    set({ accessToken: null, refreshToken: null, user: null });
  },

  logout: async () => {
    const { accessToken, apiBaseUrl } = get();
    if (accessToken) {
      try {
        await fetch(`${apiBaseUrl}/auth/logout`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'X-Client-Platform': 'mobile',
          },
        });
      } catch {
        // Ignore network error during logout
      }
    }
    await get().clearSession();
  },
}));
