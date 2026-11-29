import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatDiscussionTypeLabel,
  formatWorkshopTypeLabel,
} from "@/features/community/data/curatedCommunityFallback";
import { iamApi } from "@/features/iam/api/iamApi";
import type { UserAddressDto, UserProfileDto } from "@/features/iam/types";
import {
  formatDeliveryProviderLabel,
  formatOfferStatusLabel,
  formatOfferTypeLabel,
} from "@/features/marketplace/data/curatedMarketplaceFallback";
import { formatConversationContextLabel } from "@/features/messaging/data/curatedMessagingFallback";
import {
  formatDisputeReasonLabel,
  formatPayoutStatusLabel,
} from "@/features/payment/api/ordersWalletApi";
import routes from "@/routes";
import ProfilePage from "@/routes/customer/profile";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import {
  formatArchiveQcLabel,
  formatArticleCategoryLabel,
  formatCategoryLabel,
  formatColorToneLabel,
  formatConditionGradeLabel,
  formatFilmFormatLabel,
  formatFulfillmentInLabel,
  formatFulfillmentOutLabel,
  formatLabOrderStatusLabel,
  formatLightingLabel,
  formatMarketOrderStatusLabel,
  formatNegativePolicyLabel,
  formatProcessLabel,
  formatScannerLabel,
  formatScanResolutionLabel,
  formatWalletEntryLabel,
} from "@/shared/utils/formatters";
import {
  formatLocationArea,
  getDistrictName,
  getProvinceName,
  getWardName,
} from "@/shared/utils/vnLocations";

function collectRouteEntries(
  nodes: Array<{ path?: string; index?: boolean; file: string; children?: unknown[] }>
): Array<{ path?: string; index?: boolean; file: string }> {
  const list: Array<{ path?: string; index?: boolean; file: string }> = [];
  for (const node of nodes) {
    list.push({ path: node.path, index: node.index, file: node.file });
    if (Array.isArray(node.children)) {
      list.push(
        ...collectRouteEntries(
          node.children as Array<{
            path?: string;
            index?: boolean;
            file: string;
            children?: unknown[];
          }>
        )
      );
    }
  }
  return list;
}

describe("Part 7 — Master Route Tree, Consumer Translation Privacy & Profile Acceptance", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuthStore.getState().logout();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("declares the complete Auth & Consumer route tree inside app/routes.ts", () => {
    const entries = collectRouteEntries(
      routes as unknown as Array<{
        path?: string;
        index?: boolean;
        file: string;
        children?: unknown[];
      }>
    );

    const declaredPaths = entries
      .map((entry) => (entry.index ? "/" : entry.path))
      .filter(Boolean);

    const expectedPaths = [
      "auth/login",
      "auth/register",
      "auth/google/callback",
      "/",
      "labs",
      "labs/:slugOrId",
      "bookings/new",
      "orders/payment-callback",
      "payment/vnpay-return",
      "archive",
      "archive/rolls/:rollId",
      "marketplace",
      "marketplace/:slugOrId",
      "messages",
      "ai-assistant",
      "community",
      "community/articles/:slugOrId",
      "community/discussions/:id",
      "orders-wallet",
      "profile",
      "*",
    ];

    for (const expected of expectedPaths) {
      expect(declaredPaths).toContain(expected);
    }
  });

  it("never leaks raw enum codes or numeric province/district/ward codes in Vietnamese translation helpers", () => {
    const enumChecks: Array<[string, string]> = [
      [formatFilmFormatLabel("FMT_135"), "FMT_135"],
      [formatFilmFormatLabel("UNKNOWN_FORMAT_CODE"), "UNKNOWN_FORMAT_CODE"],
      [formatProcessLabel("C41"), "C41"],
      [formatProcessLabel("ECN2"), "ECN2"],
      [formatProcessLabel("UNKNOWN_PROCESS"), "UNKNOWN_PROCESS"],
      [formatScanResolutionLabel("TIFF_16BIT"), "TIFF_16BIT"],
      [formatConditionGradeLabel("NEAR_MINT"), "NEAR_MINT"],
      [formatCategoryLabel("POINT_AND_SHOOT"), "POINT_AND_SHOOT"],
      [formatFulfillmentInLabel("PICKUP_DELIVERY"), "PICKUP_DELIVERY"],
      [formatFulfillmentOutLabel("RETURN_DELIVERY_NEGATIVE"), "RETURN_DELIVERY_NEGATIVE"],
      [formatLabOrderStatusLabel("CHECKED_IN"), "CHECKED_IN"],
      [formatMarketOrderStatusLabel("ESCROW_HELD_AWAITING_SHIP"), "ESCROW_HELD_AWAITING_SHIP"],
      [formatMarketOrderStatusLabel("DELIVERED_INSPECTING"), "DELIVERED_INSPECTING"],
      [formatWalletEntryLabel("ESCROW_RELEASE"), "ESCROW_RELEASE"],
      [formatWalletEntryLabel("PAYOUT_LOCK"), "PAYOUT_LOCK"],
      [formatColorToneLabel("WARM_PASTEL"), "WARM_PASTEL"],
      [formatLightingLabel("BRIGHT_SUNLIGHT"), "BRIGHT_SUNLIGHT"],
      [formatArticleCategoryLabel("FILM_CHEMISTRY"), "FILM_CHEMISTRY"],
      [formatArchiveQcLabel("NEEDS_ATTENTION"), "NEEDS_ATTENTION"],
      [formatScannerLabel("NORITSU_HS1800"), "NORITSU_HS1800"],
      [formatNegativePolicyLabel("KEEP_AT_LAB_30_DAYS"), "KEEP_AT_LAB_30_DAYS"],
      [formatOfferTypeLabel("SWAP_WITH_CASH"), "SWAP_WITH_CASH"],
      [formatOfferStatusLabel("COUNTERED"), "COUNTERED"],
      [formatDeliveryProviderLabel("INTERNAL_DRIVER"), "INTERNAL_DRIVER"],
      [formatConversationContextLabel("MARKET_LISTING"), "MARKET_LISTING"],
      [formatDiscussionTypeLabel("QUESTION_QA"), "QUESTION_QA"],
      [formatWorkshopTypeLabel("DARKROOM_WORKSHOP"), "DARKROOM_WORKSHOP"],
      [formatDisputeReasonLabel("SHUTTER_METER_DEFECT"), "SHUTTER_METER_DEFECT"],
      [formatPayoutStatusLabel("PENDING"), "PENDING"],
    ];

    for (const [translated, rawCode] of enumChecks) {
      expect(translated.length).toBeGreaterThan(0);
      expect(translated).not.toContain(rawCode);
    }

    // Province, district, and ward code privacy checks (both known & unknown numeric codes)
    expect(getProvinceName("79")).toBe("TP. Hồ Chí Minh");
    expect(getProvinceName("68")).toBe("Lâm Đồng");
    expect(getProvinceName("92")).toBe("Cần Thơ");
    expect(getProvinceName("99")).toBe("Việt Nam");
    expect(getDistrictName("79", "760")).toBe("Quận 1");
    expect(getWardName("79", "760", "26734")).toBe("Phường Bến Nghé");

    const areaKnown = formatLocationArea("79", "760", "26734");
    expect(areaKnown).toBe("Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh");
    expect(areaKnown).not.toMatch(/\b(79|760|26734)\b/);

    const areaUnknown = formatLocationArea("99", "999", "99999");
    expect(areaUnknown).toBe("Việt Nam");
    expect(areaUnknown).not.toMatch(/\d/);
  });

  it("never displays userId, accountStatus, authProvider, or ROLE_CUSTOMER anywhere inside ProfilePage tabs", async () => {
    const HIDDEN_USER_UUID = "0192e8f0-3b4a-7c11-8a22-3f4e5a6b7c8e";
    const HIDDEN_ADDR_UUID = "0192e8f0-aaaa-7bbb-8ccc-111111111111";

    useAuthStore.setState({
      isAuthenticated: true,
      accessToken: "valid-jwt-token",
      refreshToken: "valid-refresh-token",
      user: {
        id: HIDDEN_USER_UUID,
        email: "huy.film@analoghub.vn",
        fullName: "Phan Gia Huy",
        phoneNumber: "0909888777",
        roles: ["CUSTOMER"],
      },
    });

    const mockProfile: UserProfileDto = {
      id: HIDDEN_USER_UUID,
      email: "huy.film@analoghub.vn",
      phoneNumber: "0909888777",
      fullName: "Phan Gia Huy",
      avatarKey: "public/avatars/phan-gia-huy.webp",
      accountStatus: "ACTIVE",
      authProvider: "GOOGLE",
      roles: ["ROLE_CUSTOMER"],
      stylePreferences: {
        favoriteFormats: ["FMT_135"],
        favoriteProcesses: ["C41"],
        preferredColorTones: ["WARM_PASTEL"],
        favoriteCameras: ["Nikon FM2"],
        shootingLevel: "WEEKEND_HOBBYIST",
      },
      createdAt: "2026-04-01T08:00:00Z",
    };

    const mockAddresses: UserAddressDto[] = [
      {
        id: HIDDEN_ADDR_UUID,
        userId: HIDDEN_USER_UUID,
        recipientName: "Phan Gia Huy",
        recipientPhone: "0909888777",
        fullAddress: "42 Nguyễn Văn Tráng",
        provinceCode: "79",
        districtCode: "760",
        wardCode: "26734",
        isDefault: true,
      },
    ];

    vi.spyOn(iamApi, "getMyProfile").mockResolvedValue(mockProfile);
    vi.spyOn(iamApi, "getMyAddresses").mockResolvedValue(mockAddresses);
    vi.spyOn(iamApi, "getMyRoleApplications").mockResolvedValue([
      {
        id: "0192e8f0-dddd-7eee-8fff-222222222222",
        userId: HIDDEN_USER_UUID,
        requestedRole: "LAB_OWNER",
        status: "PENDING",
        createdAt: "2026-11-01T10:00:00Z",
      },
    ]);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const assertNoInternalLeaks = () => {
      const text = container.textContent || "";
      expect(text).not.toContain(HIDDEN_USER_UUID);
      expect(text).not.toContain("0192e8f0");
      expect(text).not.toContain(HIDDEN_ADDR_UUID);
      expect(text).not.toContain("accountStatus");
      expect(text).not.toContain("ACTIVE");
      expect(text).not.toContain("authProvider");
      expect(text).not.toContain("GOOGLE");
      expect(text).not.toContain("LOCAL");
      expect(text).not.toContain("ROLE_CUSTOMER");
      expect(text).not.toContain("public/avatars");
      expect(text).not.toContain("LAB_OWNER");
      expect(text).not.toContain("PENDING");
      expect(text).not.toContain("26734");
    };

    await waitFor(() => {
      expect(screen.getByText("Phan Gia Huy")).toBeTruthy();
    });
    assertNoInternalLeaks();

    // Tab 2: Gu chụp phim
    fireEvent.click(screen.getByRole("button", { name: /Gu chụp phim/i }));
    await waitFor(() => {
      expect(screen.getByText(/Phim 35mm/i)).toBeTruthy();
    });
    assertNoInternalLeaks();

    // Tab 3: Sổ địa chỉ nhận phim
    fireEvent.click(screen.getByRole("button", { name: /Sổ địa chỉ nhận phim/i }));
    await waitFor(() => {
      expect(
        screen.getByText("Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh")
      ).toBeTruthy();
    });
    assertNoInternalLeaks();

    // Tab 4: Bảo mật & Đối tác
    fireEvent.click(screen.getByRole("button", { name: /Bảo mật & Đối tác/i }));
    await waitFor(() => {
      expect(screen.getByText("Mở Phòng Lab đối tác")).toBeTruthy();
    });
    assertNoInternalLeaks();
  });
});
