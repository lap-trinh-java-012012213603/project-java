import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { filmlabApi } from "@/features/filmlab/api/filmlabApi";
import type { LabDetailResponse, LabSearchHitDto } from "@/features/filmlab/types";
import LabDetailPage from "@/routes/customer/lab-detail";
import LabsDiscoveryPage from "@/routes/customer/labs";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useBookingDraftStore } from "@/shared/stores/useBookingDraftStore";

vi.mock("@/shared/components/ui/ClientLightMap", () => ({
  ClientLightMap: () => <div data-testid="mock-light-map">LightMap</div>,
}));

function renderWithRouter(ui: React.ReactNode, initialEntries: string[] = ["/"]) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

const SAMPLE_LABS: LabSearchHitDto[] = [
  {
    labId: "lab-01",
    slug: "saigon-analog-lab",
    name: "Saigon Analog Lab",
    fullAddress: "42 Trần Cao Vân, Quận 3",
    provinceCode: "79",
    districtCode: "770",
    supportedFormats: ["FMT_135", "FMT_120"],
    supportedProcesses: ["C41", "ECN2"],
    scannerModels: ["NORITSU_HS1800"],
    minPriceVnd: 65000,
    estimatedTurnaroundHours: 16,
    isAcceptingOrders: true,
    avgRating: 4.9,
    reviewCount: 64,
  },
  {
    labId: "lab-02",
    slug: "hanoi-grain-studio",
    name: "Hanoi Grain Studio",
    fullAddress: "18 Hàng Bún, Ba Đình",
    provinceCode: "01",
    districtCode: "001",
    supportedFormats: ["FMT_135"],
    supportedProcesses: ["C41", "BW"],
    scannerModels: ["FRONTIER_SP3000"],
    minPriceVnd: 75000,
    estimatedTurnaroundHours: 24,
    isAcceptingOrders: true,
    avgRating: 4.8,
    reviewCount: 38,
  },
];

const SAMPLE_LAB_DETAIL: LabDetailResponse = {
  lab: {
    id: "lab-01",
    ownerUserId: "owner-real-01",
    slug: "saigon-analog-lab",
    name: "Saigon Analog Lab",
    bio: "Chuyên tráng C-41, ECN-2 và scan Noritsu HS-1800.",
    fullAddress: "42 Trần Cao Vân, Quận 3, TP. Hồ Chí Minh",
    provinceCode: "79",
    districtCode: "770",
    latitude: 10.782,
    longitude: 106.695,
    status: "ACTIVE",
    avgRating: 4.9,
    reviewCount: 64,
  },
  packages: [
    {
      id: "pkg-c41-135",
      labId: "lab-01",
      categoryCode: "DEV_AND_SCAN",
      name: "Tráng & Scan 35mm C-41 Tiêu chuẩn",
      filmFormat: "FMT_135",
      processType: "C41",
      scanResolution: "STD_JPEG",
      unitPriceVnd: 75000,
      estimatedHours: 16,
      isActive: true,
    },
    {
      id: "pkg-ecn2-135",
      labId: "lab-01",
      categoryCode: "DEV_AND_SCAN",
      name: "Tráng & Scan 35mm ECN-2 Điện ảnh",
      filmFormat: "FMT_135",
      processType: "ECN2",
      scanResolution: "PRO_TIFF",
      unitPriceVnd: 110000,
      estimatedHours: 24,
      isActive: true,
    },
  ],
};

describe("UI-03 Lab Discovery URL sync, Compare Drawer & Lab Detail Multi-Roll Cart", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
    useBookingDraftStore.getState().resetDraft();
    vi.restoreAllMocks();
  });

  it("restores filters from URL search params, supports pagination, and opens LabCompareDrawer", async () => {
    vi.spyOn(filmlabApi, "autocompleteLabs").mockResolvedValue([]);
    const searchSpy = vi.spyOn(filmlabApi, "searchLabs").mockResolvedValue({
      items: SAMPLE_LABS,
      page: 0,
      size: 6,
      totalElements: 12,
      totalPages: 2,
    });

    renderWithRouter(
      <Routes>
        <Route path="/labs" element={<LabsDiscoveryPage />} />
      </Routes>,
      ["/labs?q=saigon&format=FMT_135&process=ECN2&sortBy=PRICE_ASC"]
    );

    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          q: "saigon",
          formats: ["FMT_135"],
          processes: ["ECN2"],
          sortBy: "PRICE_ASC",
          page: 0,
        })
      );
      expect(screen.getByRole("navigation", { name: "Phân trang" })).toBeTruthy();
    });

    // Select 2 labs to compare and open compare drawer
    const compareButtons = screen.getAllByRole("button", { name: "So sánh" });
    fireEvent.click(compareButtons[0]);
    fireEvent.click(compareButtons[1]);

    const openCompareBtn = screen.getByRole("button", { name: /So sánh ngay \(2\)/i });
    fireEvent.click(openCompareBtn);

    await waitFor(() => {
      expect(screen.getByText(/So sánh Phòng Lab \(2\/3\)/i)).toBeTruthy();
      expect(screen.getByText("Giá tốt nhất")).toBeTruthy();
    });
  });

  it("allows adding >= 2 distinct packages into cart on Lab Detail, shows Printing tab and reviews", async () => {
    vi.spyOn(filmlabApi, "getLabDetail").mockResolvedValue(SAMPLE_LAB_DETAIL);
    vi.spyOn(filmlabApi, "getLabReviews").mockResolvedValue([
      {
        id: "rev-1",
        labId: "lab-01",
        authorName: "Minh Quân",
        rating: 5,
        comment: "Scan Noritsu màu da cực đẹp.",
        filmStockLabel: "Kodak Portra 400",
        scannerLabel: "Noritsu HS-1800",
        createdAt: "2026-11-28T09:00:00Z",
        verifiedOrder: true,
      },
    ]);

    renderWithRouter(
      <Routes>
        <Route path="/labs/:slugOrId" element={<LabDetailPage />} />
      </Routes>,
      ["/labs/saigon-analog-lab"]
    );

    await waitFor(() => {
      expect(screen.getByText("Saigon Analog Lab")).toBeTruthy();
    });

    // Printing tab exists
    expect(screen.getAllByText(/In ảnh \(Printing\)/i).length).toBeGreaterThanOrEqual(1);

    // Add 2 distinct packages into cart
    const addButtons = screen.getAllByRole("button", { name: /Thêm vào giỏ cuộn phim/i });
    expect(addButtons.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(addButtons[0]);
    fireEvent.click(addButtons[1]);

    expect(useBookingDraftStore.getState().items.length).toBe(2);
    expect(screen.getByText("2 cuộn")).toBeTruthy();
    expect(screen.getByText("185.000 ₫")).toBeTruthy();

    // Reviews section rendered
    await waitFor(() => {
      expect(screen.getByText("Scan Noritsu màu da cực đẹp.")).toBeTruthy();
    });
  });

  it("shows confirmation modal when adding package from a different lab than current cart", async () => {
    useBookingDraftStore.getState().setLabContext({
      labId: "lab-old",
      labSlug: "old-lab",
      labName: "Old Darkroom Lab",
      labAddress: "123 Lê Lợi",
      labOwnerUserId: "owner-old",
    });
    useBookingDraftStore.getState().addOrUpdateItem({
      servicePackageId: "pkg-old",
      packageName: "Gói cũ",
      filmFormat: "FMT_135",
      processType: "C41",
      scanResolution: "STD_JPEG",
      unitPriceVnd: 60000,
      rollQuantity: 1,
      pushPullStops: 0,
    });

    vi.spyOn(filmlabApi, "getLabDetail").mockResolvedValue(SAMPLE_LAB_DETAIL);
    vi.spyOn(filmlabApi, "getLabReviews").mockResolvedValue([]);

    renderWithRouter(
      <Routes>
        <Route path="/labs/:slugOrId" element={<LabDetailPage />} />
      </Routes>,
      ["/labs/saigon-analog-lab"]
    );

    await waitFor(() => {
      expect(screen.getByText("Saigon Analog Lab")).toBeTruthy();
    });

    const addButtons = screen.getAllByRole("button", { name: /Thêm vào giỏ cuộn phim/i });
    fireEvent.click(addButtons[0]);

    expect(screen.getByText("Thay đổi Phòng Lab trong giỏ cuộn phim?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Đổi sang Saigon Analog Lab/i }));

    expect(useBookingDraftStore.getState().labId).toBe("lab-01");
    expect(useBookingDraftStore.getState().items).toHaveLength(1);
    expect(useBookingDraftStore.getState().items[0].servicePackageId).toBe("pkg-c41-135");
  });
});
