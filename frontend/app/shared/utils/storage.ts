import type { StateStorage } from "zustand/middleware";

export const ssrSafeLocalStorage: StateStorage = {
  getItem: (name: string) => {
    if (typeof window === "undefined" || !window.localStorage) return null;
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // Bỏ qua nếu bộ nhớ trình duyệt bị khóa
    }
  },
  removeItem: (name: string) => {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Bỏ qua
    }
  },
};
