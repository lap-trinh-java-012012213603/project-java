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
  CreateLabReviewInput,
  FilmStockDto,
  HomeArticleSummaryDto,
  HomeListingHitDto,
  LabAutocompleteResponse,
  LabAutocompleteSuggestionDto,
  LabDetailResponse,
  LabReviewDto,
  LabSearchParams,
  LabSearchResponse,
} from "../types";

const CURATED_LAB_REVIEWS: LabReviewDto[] = [
  {
    id: "rev-01",
    labId: "default",
    authorName: "Trần Minh Quân",
    rating: 5,
    comment:
      "Màu da lên cực kỳ tự nhiên trên Kodak Portra 400, file scan sạch bụi và trả ảnh chỉ sau 14 tiếng. Đóng gói phim gốc cắt 6 khung rất cẩn thận.",
    filmStockLabel: "Kodak Portra 400 · 35mm",
    scannerLabel: "Noritsu HS-1800",
    samplePhotoUrls: [
      "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=640&q=80",
      "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=640&q=80",
    ],
    createdAt: "2026-11-28T09:30:00Z",
    verifiedOrder: true,
  },
  {
    id: "rev-02",
    labId: "default",
    authorName: "Lê Thảo Vy",
    rating: 5,
    comment:
      "Tráng ECN-2 tẩy lớp remjet sạch hoàn toàn, không vệt loang. Mình chọn thêm in ảnh 10×15 giấy Matte cầm rất đã tay.",
    filmStockLabel: "Kodak Vision3 500T · ECN-2",
    scannerLabel: "Fuji Frontier SP-3000",
    samplePhotoUrls: [
      "https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=640&q=80",
    ],
    createdAt: "2026-11-20T15:10:00Z",
    verifiedOrder: true,
  },
  {
    id: "rev-03",
    labId: "default",
    authorName: "Nguyễn Hoàng Nam",
    rating: 4,
    comment:
      "Nhân viên tư vấn đẩy sáng +1 stop rất nhiệt tình. Giờ cao điểm cuối tuần hơi lâu hơn dự kiến khoảng 2 tiếng nhưng chất lượng scan ổn định.",
    filmStockLabel: "Ilford HP5 Plus 400 · Đen trắng",
    scannerLabel: "Noritsu HS-1800",
    createdAt: "2026-11-12T11:45:00Z",
    verifiedOrder: true,
  },
  {
    id: "rev-04",
    labId: "default",
    authorName: "Phạm Bảo Ngọc",
    rating: 5,
    comment:
      "Có cuộn bị tuột phim không lên ảnh được lab báo minh bạch và hoàn ngay 100% tiền scan vào ví. Rất yên tâm gửi cuộn quan trọng.",
    filmStockLabel: "Fujifilm C200 · 35mm",
    scannerLabel: "Fuji Frontier SP-3000",
    samplePhotoUrls: [
      "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=640&q=80",
    ],
    createdAt: "2026-11-04T08:15:00Z",
    verifiedOrder: true,
  },
];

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
      if (params.onlyAccepting && lab.isAcceptingOrders === false) return false;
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

    const limit = Math.max(1, params.size ?? 12);
    const requestedPage = Math.max(0, params.page ?? 0);
    const totalPages = Math.max(1, Math.ceil(sorted.length / limit));
    const safePage = Math.min(requestedPage, totalPages - 1);
    const start = safePage * limit;
    const sliced = sorted.slice(start, start + limit);
    return {
      items: sliced,
      page: safePage,
      size: limit,
      totalElements: sorted.length,
      totalPages,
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

  async getLabReviews(labId: string): Promise<LabReviewDto[]> {
    try {
      const { data } = await httpClient.get<
        ApiResponse<LabReviewDto[] | PageResponse<LabReviewDto>> | LabReviewDto[]
      >(`/api/v1/labs/${encodeURIComponent(labId)}/reviews`);
      const unwrapped = unwrapApiData(data);
      if (Array.isArray(unwrapped)) {
        return unwrapped;
      }
      const items = extractPageItems(unwrapped as PageResponse<LabReviewDto>);
      if (items.length > 0) {
        return items;
      }
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      // TODO(backend-phase): Bỏ fallback khi LabReviewController mở GET /api/v1/labs/{labId}/reviews.
      if (status && ![403, 404, 405, 501].includes(status)) {
        // Vẫn trả fallback mượt ở trang public detail khi mạng offline
      }
    }
    return CURATED_LAB_REVIEWS.map((rev) => ({ ...rev, labId }));
  },

  async createLabReview(
    labId: string,
    payload: CreateLabReviewInput,
    authorNameFallback = "Thành viên AnalogHub"
  ): Promise<LabReviewDto> {
    try {
      const { data } = await httpClient.post<ApiResponse<LabReviewDto> | LabReviewDto>(
        `/api/v1/labs/${encodeURIComponent(labId)}/reviews`,
        payload
      );
      return unwrapApiData(data);
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      // TODO(backend-phase): Bỏ fallback khi LabReviewController mở POST /api/v1/labs/{labId}/reviews.
      if (!status || status === 403 || status === 404 || status === 405 || status === 501) {
        return {
          id: `rev-local-${Date.now()}`,
          labId,
          authorName: authorNameFallback,
          rating: payload.rating,
          comment: payload.comment.trim(),
          filmStockLabel: payload.filmStockLabel?.trim() || undefined,
          scannerLabel: payload.scannerLabel?.trim() || undefined,
          createdAt: new Date().toISOString(),
          verifiedOrder: true,
        };
      }
      throw error;
    }
  },
};
