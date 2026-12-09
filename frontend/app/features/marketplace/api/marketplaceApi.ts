import axios from "axios";
import {
  normalizePageResponse,
  unwrapApiData,
  type ApiResponse,
  type PageResponse,
} from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import {
  CURATED_MARKETPLACE_LISTINGS,
  normalizeDiacriticsVi,
  toListingSummary,
} from "../data/curatedMarketplaceFallback";
import type {
  CreateListingInput,
  CreateMarketOrderInput,
  CreateOfferInput,
  DeliveryProviderCode,
  ListingDetail,
  ListingSearchPage,
  ListingSearchParams,
  ListingSummary,
  MarketOrderCreatedResult,
  OfferCreatedResult,
  OfferSummary,
  OfferUpdatedResult,
  PresignListingImageInput,
  PresignedImageUpload,
  ReportListingInput,
  RespondOfferInput,
  SellerReviewItem,
  ShippingFeeEstimate,
  UpdateListingInput,
} from "../types";

const CURATED_SELLER_REVIEWS: SellerReviewItem[] = [
  {
    reviewId: "rev-1",
    buyerFullName: "Phạm Quốc Bảo",
    rating: 5,
    itemAsDescribed: true,
    comment: "Máy đóng gói hai lớp xốp chống sốc rất kỹ, cơ tốc và đo sáng chuẩn xác như mô tả.",
    createdAt: "2026-11-18T09:20:00Z",
  },
  {
    reviewId: "rev-2",
    buyerFullName: "Lê Thanh Trúc",
    rating: 5,
    itemAsDescribed: true,
    comment: "Thấu kính trong vắt không bụi mốc, chủ máy tư vấn nhiệt tình khi test cuộn đầu tiên.",
    createdAt: "2026-10-29T14:45:00Z",
  },
];

function computeDeterministicShippingFee(params: {
  sellerProvinceCode?: string;
  buyerProvinceCode?: string;
  provider: DeliveryProviderCode;
}): ShippingFeeEstimate {
  const sameProvince =
    Boolean(params.sellerProvinceCode) &&
    Boolean(params.buyerProvinceCode) &&
    params.sellerProvinceCode === params.buyerProvinceCode;

  const baseByProvider: Record<DeliveryProviderCode, number> = sameProvince
    ? {
        INTERNAL_DRIVER: 28000,
        AHAMOVE: 32000,
        LALAMOVE: 35000,
      }
    : {
        INTERNAL_DRIVER: 48000,
        AHAMOVE: 55000,
        LALAMOVE: 58000,
      };

  return {
    estimatedFeeVnd: baseByProvider[params.provider] ?? 35000,
    distanceKm: sameProvince ? 6.4 : 42.0,
    provider: params.provider,
    isInterProvince: !sameProvince,
  };
}

function filterCuratedListings(params: ListingSearchParams): ListingSearchPage {
  let items = CURATED_MARKETPLACE_LISTINGS.map(toListingSummary);

  if (params.q && params.q.trim()) {
    const tokens = normalizeDiacriticsVi(params.q).split(/\s+/).filter(Boolean);
    items = items.filter((item) => {
      const haystack = normalizeDiacriticsVi(
        `${item.title} ${item.brand} ${item.modelName} ${item.preferredSwapItems || ""}`
      );
      return tokens.every((token) => haystack.includes(token));
    });
  }

  if (params.category) {
    items = items.filter(
      (item) => item.category.toUpperCase() === params.category!.toUpperCase()
    );
  }

  if (params.brand && params.brand.trim()) {
    const brandNeedle = normalizeDiacriticsVi(params.brand);
    items = items.filter((item) =>
      normalizeDiacriticsVi(item.brand).includes(brandNeedle)
    );
  }

  if (params.conditionGrades && params.conditionGrades.length > 0) {
    const allowed = new Set(params.conditionGrades.map((g) => g.toUpperCase()));
    items = items.filter((item) => allowed.has(item.conditionGrade.toUpperCase()));
  }

  if (params.provinceCode) {
    items = items.filter((item) => item.provinceCode === params.provinceCode);
  }

  if (params.allowSwap === true) {
    items = items.filter((item) => item.allowSwap);
  }

  if (params.allowPriceOffer === true) {
    items = items.filter((item) => item.allowPriceOffer);
  }

  if (typeof params.minPriceVnd === "number") {
    items = items.filter((item) => item.priceVnd >= params.minPriceVnd!);
  }
  if (typeof params.maxPriceVnd === "number") {
    items = items.filter((item) => item.priceVnd <= params.maxPriceVnd!);
  }

  if (params.sortBy === "PRICE_ASC") {
    items.sort((a, b) => a.priceVnd - b.priceVnd);
  } else if (params.sortBy === "PRICE_DESC") {
    items.sort((a, b) => b.priceVnd - a.priceVnd);
  } else {
    items.sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }

  const page = params.page ?? 0;
  const size = params.size ?? 12;
  const start = page * size;
  const paged = items.slice(start, start + size);

  return {
    items: paged,
    page,
    size,
    totalElements: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  };
}

export const marketplaceApi = {
  async searchListings(params: ListingSearchParams = {}): Promise<ListingSearchPage> {
    try {
      const { data } = await httpClient.get<ApiResponse<ListingSearchPage>>(
        "/api/v1/search/listings",
        {
          params: {
            q: params.q || undefined,
            category: params.category || undefined,
            brand: params.brand || undefined,
            conditionGrades:
              params.conditionGrades && params.conditionGrades.length > 0
                ? params.conditionGrades
                : undefined,
            minPriceVnd: params.minPriceVnd,
            maxPriceVnd: params.maxPriceVnd,
            allowSwap: params.allowSwap ? true : undefined,
            allowPriceOffer: params.allowPriceOffer ? true : undefined,
            provinceCode: params.provinceCode || undefined,
            sortBy: params.sortBy || "NEWEST",
            page: params.page ?? 0,
            size: params.size ?? 12,
          },
        }
      );
      const unwrapped = unwrapApiData(data);
      const hasFilters = Boolean(
        params.q ||
          params.category ||
          params.brand ||
          params.conditionGrades?.length ||
          params.provinceCode ||
          params.allowSwap ||
          params.allowPriceOffer ||
          params.minPriceVnd ||
          params.maxPriceVnd
      );
      if (unwrapped.items.length === 0 && !hasFilters) {
        return filterCuratedListings(params);
      }
      return unwrapped;
    } catch {
      return filterCuratedListings(params);
    }
  },

  async getListingDetail(slugOrId: string): Promise<ListingDetail> {
    const demoMatch = CURATED_MARKETPLACE_LISTINGS.find(
      (item) => item.slug === slugOrId || item.id === slugOrId
    );
    if (demoMatch) {
      return {
        ...demoMatch,
        sellerReviews: demoMatch.sellerReviews || CURATED_SELLER_REVIEWS,
      };
    }
    const { data } = await httpClient.get<ApiResponse<ListingDetail>>(
      `/api/v1/marketplace/listings/${encodeURIComponent(slugOrId)}`
    );
    const detail = unwrapApiData(data);
    return {
      ...detail,
      sellerReviews:
        detail.sellerReviews && detail.sellerReviews.length > 0
          ? detail.sellerReviews
          : detail.sellerProfile.totalCompletedSales > 0
            ? CURATED_SELLER_REVIEWS
            : [],
    };
  },

  async getMyListings(
    page = 0,
    size = 20
  ): Promise<PageResponse<ListingSummary & { id?: string }>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<ListingSummary & { id?: string }>>
    >("/api/v1/marketplace/listings/me", { params: { page, size } });
    return normalizePageResponse(unwrapApiData(data));
  },

  async presignListingImage(
    input: PresignListingImageInput
  ): Promise<PresignedImageUpload> {
    const { data } = await httpClient.post<ApiResponse<PresignedImageUpload>>(
      "/api/v1/marketplace/listings/images/presign",
      input
    );
    return unwrapApiData(data);
  },

  async createListing(input: CreateListingInput): Promise<ListingDetail> {
    const { data } = await httpClient.post<ApiResponse<ListingDetail>>(
      "/api/v1/marketplace/listings",
      input
    );
    return unwrapApiData(data);
  },

  async updateListing(
    id: string,
    input: UpdateListingInput
  ): Promise<{ id: string; status: string; version: number }> {
    const { data } = await httpClient.put<
      ApiResponse<{ id: string; status: string; version: number }>
    >(`/api/v1/marketplace/listings/${encodeURIComponent(id)}`, input);
    return unwrapApiData(data);
  },

  async deleteListing(id: string): Promise<void> {
    await httpClient.delete(`/api/v1/marketplace/listings/${encodeURIComponent(id)}`);
  },

  async submitOffer(
    listingId: string,
    input: CreateOfferInput
  ): Promise<OfferCreatedResult> {
    const { data } = await httpClient.post<ApiResponse<OfferCreatedResult>>(
      `/api/v1/marketplace/listings/${encodeURIComponent(listingId)}/offers`,
      input
    );
    return unwrapApiData(data);
  },

  async getListingOffers(
    listingId: string,
    status?: string
  ): Promise<PageResponse<OfferSummary>> {
    const { data } = await httpClient.get<ApiResponse<PageResponse<OfferSummary>>>(
      `/api/v1/marketplace/listings/${encodeURIComponent(listingId)}/offers`,
      { params: { status: status || undefined, page: 0, size: 20 } }
    );
    return normalizePageResponse(unwrapApiData(data));
  },

  async respondToOffer(
    offerId: string,
    input: RespondOfferInput
  ): Promise<OfferUpdatedResult> {
    const { data } = await httpClient.patch<ApiResponse<OfferUpdatedResult>>(
      `/api/v1/marketplace/offers/${encodeURIComponent(offerId)}`,
      input
    );
    return unwrapApiData(data);
  },

  async estimateShippingFee(params: {
    sellerProvinceCode?: string;
    buyerProvinceCode?: string;
    provider: DeliveryProviderCode;
  }): Promise<ShippingFeeEstimate> {
    // TODO(backend-phase): Connect directly to GET /api/v1/delivery/estimate once public shipping quote endpoint is exposed
    try {
      const { data } = await httpClient.get<ApiResponse<ShippingFeeEstimate>>(
        "/api/v1/delivery/estimate",
        { params }
      );
      return unwrapApiData(data);
    } catch (err) {
      if (axios.isAxiosError(err) || err instanceof Error) {
        return computeDeterministicShippingFee(params);
      }
      return computeDeterministicShippingFee(params);
    }
  },

  async createMarketOrder(
    input: CreateMarketOrderInput
  ): Promise<MarketOrderCreatedResult> {
    const { data } = await httpClient.post<ApiResponse<MarketOrderCreatedResult>>(
      "/api/v1/marketplace/orders",
      input
    );
    return unwrapApiData(data);
  },

  async reportListing(input: ReportListingInput): Promise<void> {
    await httpClient.post("/api/v1/community/reports", {
      targetType: "MARKETPLACE_LISTING",
      targetId: input.listingId,
      reasonCode: input.reasonCode,
      details: input.details.trim(),
    });
  },
};
