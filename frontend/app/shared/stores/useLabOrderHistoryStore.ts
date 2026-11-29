import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ssrSafeLocalStorage } from "../utils/storage";

export interface SavedLabOrderSummary {
  orderId: string;
  orderCode: string;
  userId?: string;
  labId: string;
  labName: string;
  labOwnerUserId?: string;
  totalRolls: number;
  totalAmountVnd: number;
  status: string;
  createdAt: string;
}

interface LabOrderHistoryState {
  orders: SavedLabOrderSummary[];
  recordOrder: (order: SavedLabOrderSummary) => void;
  updateOrderStatus: (orderId: string, status: string) => void;
}

export const useLabOrderHistoryStore = create<LabOrderHistoryState>()(
  persist(
    (set) => ({
      orders: [],
      recordOrder: (order) =>
        set((state) => {
          const filtered = state.orders.filter((item) => item.orderId !== order.orderId);
          return { orders: [order, ...filtered].slice(0, 30) };
        }),
      updateOrderStatus: (orderId, status) =>
        set((state) => ({
          orders: state.orders.map((item) =>
            item.orderId === orderId ? { ...item, status } : item
          ),
        })),
    }),
    {
      name: "analoghub_lab_orders_history",
      storage: createJSONStorage(() => ssrSafeLocalStorage),
    }
  )
);
