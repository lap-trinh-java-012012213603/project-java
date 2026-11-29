import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ssrSafeLocalStorage } from "../utils/storage";

export type UserRole = "CUSTOMER" | "EXPERT" | "LAB_OWNER" | (string & {});

export interface UserStylePreferences {
  favoriteFormats?: string[];
  favoriteProcesses?: string[];
  preferredColorTones?: string[];
  favoriteCameras?: string[];
  shootingLevel?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  phoneNumber?: string;
  avatarUrl?: string;
  stylePreferences?: UserStylePreferences;
  roles: UserRole[];
}

export interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  setAuth: (token: string, user: AuthUser, refreshToken?: string | null) => void;
  setAccessToken: (token: string) => void;
  setTokens: (accessToken: string, refreshToken?: string | null) => void;
  updateUser: (patch: Partial<AuthUser>) => void;
  hasRole: (role: UserRole | UserRole[]) => boolean;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      isAuthenticated: false,

      setAuth: (accessToken, user, refreshToken = null) =>
        set({
          accessToken,
          refreshToken,
          user,
          isAuthenticated: true,
        }),

      setAccessToken: (accessToken) =>
        set({
          accessToken,
          isAuthenticated: true,
        }),

      setTokens: (accessToken, refreshToken) =>
        set((state) => ({
          accessToken,
          refreshToken: refreshToken !== undefined ? refreshToken : state.refreshToken,
          isAuthenticated: true,
        })),

      updateUser: (patch) =>
        set((state) => ({
          user: state.user ? { ...state.user, ...patch } : null,
        })),

      hasRole: (role) => {
        const userRoles = get().user?.roles || [];
        if (Array.isArray(role)) {
          return role.some((r) => userRoles.includes(r));
        }
        return userRoles.includes(role);
      },

      logout: () =>
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          isAuthenticated: false,
        }),
    }),
    {
      name: "analoghub_auth_session",
      storage: createJSONStorage(() => ssrSafeLocalStorage),
      partialize: (state) => ({
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);
