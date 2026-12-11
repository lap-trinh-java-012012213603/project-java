import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ssrSafeLocalStorage } from "../utils/storage";

export type PrintPaperSize = "10x15" | "13x18";
export type PrintPaperFinish = "MATTE" | "GLOSSY";

export interface BookingPrintOption {
  enabled: boolean;
  size: PrintPaperSize;
  finish: PrintPaperFinish;
  pricePerRollVnd: number;
}

export const PRINT_OPTION_PRICES_VND: Record<PrintPaperSize, number> = {
  "10x15": 45000,
  "13x18": 65000,
};

export interface BookingDraftRollItem {
  draftItemId: string;
  servicePackageId: string;
  packageName: string;
  filmFormat: string;
  processType: string;
  scanResolution: string;
  unitPriceVnd: number;
  filmStockId?: string;
  filmStockName?: string;
  rollQuantity: number;
  pushPullStops: number;
  specialInstructions?: string;
  printOption?: BookingPrintOption;
}

export interface BookingDraftState {
  labId: string | null;
  labSlug: string | null;
  labName: string | null;
  labAddress: string | null;
  labOwnerUserId: string | null;
  fulfillmentIn: "SELF_DROP_OFF" | "PICKUP_DELIVERY";
  fulfillmentOut: "DIGITAL_ONLY" | "SELF_PICKUP_NEGATIVE" | "RETURN_DELIVERY_NEGATIVE";
  negativeHandlingPolicy: string;
  selectedAddressId: string | null;
  items: BookingDraftRollItem[];
  setLabContext: (ctx: {
    labId: string;
    labSlug: string;
    labName: string;
    labAddress: string;
    labOwnerUserId: string;
  }) => void;
  addOrUpdateItem: (item: Omit<BookingDraftRollItem, "draftItemId">) => void;
  updateItem: (draftItemId: string, patch: Partial<BookingDraftRollItem>) => void;
  removeItem: (draftItemId: string) => void;
  setFulfillment: (patch: {
    fulfillmentIn?: "SELF_DROP_OFF" | "PICKUP_DELIVERY";
    fulfillmentOut?: "DIGITAL_ONLY" | "SELF_PICKUP_NEGATIVE" | "RETURN_DELIVERY_NEGATIVE";
    negativeHandlingPolicy?: string;
    selectedAddressId?: string | null;
  }) => void;
  resetDraft: () => void;
}

export const useBookingDraftStore = create<BookingDraftState>()(
  persist(
    (set, get) => ({
      labId: null,
      labSlug: null,
      labName: null,
      labAddress: null,
      labOwnerUserId: null,
      fulfillmentIn: "SELF_DROP_OFF",
      fulfillmentOut: "DIGITAL_ONLY",
      negativeHandlingPolicy: "HOLD_30_DAYS",
      selectedAddressId: null,
      items: [],

      setLabContext: (ctx) => {
        const currentLabId = get().labId;
        const isSwitchingLab = currentLabId !== null && currentLabId !== ctx.labId;
        set({
          ...ctx,
          items: isSwitchingLab ? [] : get().items,
        });
      },

      addOrUpdateItem: (item) =>
        set((state) => ({
          items: [
            ...state.items,
            {
              ...item,
              draftItemId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            },
          ],
        })),

      updateItem: (draftItemId, patch) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.draftItemId === draftItemId ? { ...item, ...patch } : item
          ),
        })),

      removeItem: (draftItemId) =>
        set((state) => ({
          items: state.items.filter((item) => item.draftItemId !== draftItemId),
        })),

      setFulfillment: (patch) => set((state) => ({ ...state, ...patch })),

      resetDraft: () =>
        set({
          labId: null,
          labSlug: null,
          labName: null,
          labAddress: null,
          labOwnerUserId: null,
          fulfillmentIn: "SELF_DROP_OFF",
          fulfillmentOut: "DIGITAL_ONLY",
          negativeHandlingPolicy: "HOLD_30_DAYS",
          selectedAddressId: null,
          items: [],
        }),
    }),
    {
      name: "analoghub_booking_draft",
      storage: createJSONStorage(() => ssrSafeLocalStorage),
    }
  )
);
