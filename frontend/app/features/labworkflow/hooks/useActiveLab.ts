import { create } from "zustand";
import { useAuthStore, type LabMembership } from "@/shared/stores/useAuthStore";
import { DEFAULT_DEMO_LAB_ID } from "../api/labWorkflowApi";

interface ActiveLabState {
  selectedLabId: string | null;
  setSelectedLabId: (labId: string) => void;
}

export const useActiveLabStore = create<ActiveLabState>((set) => ({
  selectedLabId: null,
  setSelectedLabId: (labId) => set({ selectedLabId: labId }),
}));

export function useActiveLab(): {
  labId: string;
  activeLab: LabMembership | null;
  memberships: LabMembership[];
  setSelectedLabId: (labId: string) => void;
  hasRealLab: boolean;
} {
  const user = useAuthStore((s) => s.user);
  const selectedLabId = useActiveLabStore((s) => s.selectedLabId);
  const setSelectedLabId = useActiveLabStore((s) => s.setSelectedLabId);

  const memberships = user?.labMemberships ?? [];
  const activeLab =
    memberships.find((m) => m.labId === selectedLabId) ?? memberships[0] ?? null;

  return {
    labId: activeLab?.labId || DEFAULT_DEMO_LAB_ID,
    activeLab,
    memberships,
    setSelectedLabId,
    hasRealLab: Boolean(activeLab),
  };
}
