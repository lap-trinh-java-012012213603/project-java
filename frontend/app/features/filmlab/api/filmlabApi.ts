import {
  extractPageItems,
  unwrapApiData,
  type ApiResponse,
  type PageResponse,
} from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import {
  CURATED_ARTICLES,
  CURATED_FILM_STOCKS,
  CURATED_LABS,
  CURATED_LISTINGS,
  findCuratedLabDetail,
} from "../data/curatedShowcaseFallback";
import type {
  FilmStockDto,
  HomeArticleSummaryDto,
  HomeListingHitDto,
  LabAutocompleteResponse,
  LabAutocompleteSuggestionDto,
  LabDetailResponse,
  LabSearchParams,
  LabSearchResponse,
} from "../types";

export const filmlabApi = {
  async searchLabs(params: LabSearchParams): Promise<LabSearchResponse> {
    try {
      const { data } = await httpClient.get<ApiResponse<LabSearchResponse>>(
        "/api/v1/search/labs",
        { params }
      );
      const result = unwrapApiData(data);
      if (result && Array.isArray(result.items) && result.items.length > 0) {
        return result;
      }
    } catch {
      // Fallback gracefully when backend/Elasticsearch is offline or empty
    }

    const qLower = (params.q || "").trim().toLowerCase();
    const filtered = CURATED_LABS.filter((lab) => {
      if (params.provinceCode && lab.provinceCode !== params.provinceCode) return false;
      if (
        params.formats &&
        params.formats.length > 0 &&
        !params.formats.some((fmt) => lab.supportedFormats.includes(fmt))
      ) {
        return false;
      }
      if (
        params.processes &&
        params.processes.length > 0 &&
        !params.processes.some((proc) => lab.supportedProcesses.includes(proc))
      ) {
        return false;
      }
      if (
        params.scannerModels &&
        params.scannerModels.length > 0 &&
        !params.scannerModels.some((sc) => lab.scannerModels.includes(sc))
      ) {
        return false;
      }
      if (qLower) {
        const haystack = `${lab.name} ${lab.fullAddress} ${lab.bio || ""}`.toLowerCase();
        if (!haystack.includes(qLower)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (params.sortBy === "PRICE_ASC") {
        return (a.minPriceVnd ?? 0) - (b.minPriceVnd ?? 0);
      }
      if (params.sortBy === "TURNAROUND_ASC") {
        return (a.estimatedTurnaroundHours ?? 24) - (b.estimatedTurnaroundHours ?? 24);
      }
      return (b.avgRating ?? 4.8) - (a.avgRating ?? 4.8);
    });

    const limit = params.size ?? 20;
    const sliced = sorted.slice(0, limit);
    return {
      items: sliced,
      page: 0,
      size: limit,
      totalElements: sorted.length,
      totalPages: 1,
    };
  },

  async autocompleteLabs(
    prefix: string,
    provinceCode?: string,
    limit = 6
  ): Promise<LabAutocompleteSuggestionDto[]> {
    const cleanPrefix = prefix.trim();
    if (cleanPrefix.length < 2) return [];
    try {
      const { data } = await httpClient.get<ApiResponse<LabAutocompleteResponse>>(
        "/api/v1/search/labs/autocomplete",
        {
          params: {
            prefix: cleanPrefix,
            provinceCode: provinceCode || undefined,
            limit,
          },
        }
      );
      const unwrapped = unwrapApiData(data);
      if (unwrapped?.suggestions?.length) {
        return unwrapped.suggestions;
      }
    } catch {
      // Fallback sang dữ liệu gợi ý mẫu nếu chưa có Elasticsearch
    }

    const qLower = cleanPrefix.toLowerCase();
    return CURATED_LABS.filter(
      (lab) =>
        (!provinceCode || lab.provinceCode === provinceCode) &&
        `${lab.name} ${lab.fullAddress}`.toLowerCase().includes(qLower)
    )
      .slice(0, limit)
      .map((lab) => ({
        labId: lab.labId,
        slug: lab.slug,
        name: lab.name,
        shortAddress: lab.fullAddress,
        avgRating: lab.avgRating,
        minPriceVnd: lab.minPriceVnd,
        isAcceptingOrders: lab.isAcceptingOrders,
      }));
  },

  async getLabDetail(slugOrId: string): Promise<LabDetailResponse> {
    try {
      const { data } = await httpClient.get<LabDetailResponse | ApiResponse<LabDetailResponse>>(
        `/api/v1/labs/${encodeURIComponent(slugOrId)}`
      );
      const detail = unwrapApiData(data);
      if (detail?.lab?.id) {
        return detail;
      }
    } catch {
      // Fallback sang chi tiết lab mẫu nếu slug là mẫu hoặc server đang offline
    }
    return findCuratedLabDetail(slugOrId);
  },

  async getFilmStocks(): Promise<FilmStockDto[]> {
    try {
      const { data } = await httpClient.get<FilmStockDto[] | ApiResponse<FilmStockDto[]>>(
        "/api/v1/film-stocks"
      );
      const stocks = unwrapApiData(data);
      if (Array.isArray(stocks) && stocks.length > 0) {
        return stocks;
      }
    } catch {
      // Fallback sang danh mục film chuẩn
    }
    return CURATED_FILM_STOCKS;
  },

  async getFeaturedListings(size = 4): Promise<HomeListingHitDto[]> {
    try {
      const { data } = await httpClient.get<ApiResponse<{ items: HomeListingHitDto[] }>>(
        "/api/v1/search/listings",
        { params: { size } }
      );
      const result = unwrapApiData(data);
      if (result?.items?.length) {
        return result.items.slice(0, size);
      }
    } catch {
      // Fallback mượt cho Trang chủ
    }
    return CURATED_LISTINGS.slice(0, size);
  },

  async getFeaturedArticles(size = 3): Promise<HomeArticleSummaryDto[]> {
    try {
      const { data } = await httpClient.get<ApiResponse<PageResponse<HomeArticleSummaryDto>>>(
        "/api/v1/community/articles",
        { params: { size, page: 0 } }
      );
      const items = extractPageItems(unwrapApiData(data));
      if (items.length > 0) {
        return items.slice(0, size);
      }
    } catch {
      // Fallback mượt cho Trang chủ
    }
    return CURATED_ARTICLES.slice(0, size);
  },

  async openLabConversation(payload: {
    labId: string;
    recipientUserId: string;
    labName: string;
    initialMessage: string;
  }): Promise<{ conversationId: string }> {
    const { data } = await httpClient.post<ApiResponse<{ conversationId: string }>>(
      "/api/v1/conversations",
      {
        contextType: "LAB_ORDER",
        contextReferenceId: payload.labId,
        recipientUserId: payload.recipientUserId,
        contextTitleSnapshot: payload.labName,
        initialMessage: payload.initialMessage,
      }
    );
    return unwrapApiData(data);
  },
};
