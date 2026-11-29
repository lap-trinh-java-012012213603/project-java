import {
  normalizePageResponse,
  unwrapApiData,
  type ApiResponse,
  type PageResponse,
} from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import {
  CURATED_ARTICLES,
  CURATED_DISCUSSIONS,
  CURATED_WORKSHOPS,
  toArticleSummary,
  toDiscussionSummary,
} from "../data/curatedCommunityFallback";
import type {
  ArticleDetail,
  ArticleSummary,
  CommunityComment,
  CreateArticleInput,
  CreateCommentInput,
  CreateDiscussionInput,
  DiscussionDetail,
  DiscussionSummary,
  ReactionUpdatedResult,
  ToggleReactionInput,
  WorkshopItem,
  WorkshopRegistrationResult,
} from "../types";

export const communityApi = {
  async listArticles(params?: {
    category?: string;
    keyword?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<ArticleSummary>> {
    try {
      const { data } = await httpClient.get<ApiResponse<PageResponse<ArticleSummary>>>(
        "/api/v1/community/articles",
        {
          params: {
            category: params?.category || undefined,
            keyword: params?.keyword || undefined,
            page: params?.page ?? 0,
            size: params?.size ?? 12,
          },
        }
      );
      const unwrapped = normalizePageResponse(unwrapApiData(data));
      if (
        (unwrapped.items?.length ?? 0) === 0 &&
        !params?.category &&
        !params?.keyword
      ) {
        return {
          items: CURATED_ARTICLES.map(toArticleSummary),
          page: 0,
          size: 12,
          totalElements: CURATED_ARTICLES.length,
          totalPages: 1,
        };
      }
      return unwrapped;
    } catch {
      const items = CURATED_ARTICLES.map(toArticleSummary).filter((art) => {
        if (params?.category && art.category !== params.category) return false;
        if (
          params?.keyword &&
          !art.title.toLowerCase().includes(params.keyword.toLowerCase())
        ) {
          return false;
        }
        return true;
      });
      return {
        items,
        page: 0,
        size: 12,
        totalElements: items.length,
        totalPages: 1,
      };
    }
  },

  async getArticleDetail(slugOrId: string): Promise<ArticleDetail> {
    const demoMatch = CURATED_ARTICLES.find(
      (a) => a.slug === slugOrId || a.id === slugOrId
    );
    if (demoMatch) return demoMatch;

    const { data } = await httpClient.get<ApiResponse<ArticleDetail>>(
      `/api/v1/community/articles/${encodeURIComponent(slugOrId)}`
    );
    return unwrapApiData(data);
  },

  async createArticle(input: CreateArticleInput): Promise<ArticleDetail> {
    const { data } = await httpClient.post<ApiResponse<ArticleDetail>>(
      "/api/v1/community/articles",
      input
    );
    return unwrapApiData(data);
  },

  async listDiscussions(params?: {
    postType?: string;
    unansweredOnly?: boolean;
    sortBy?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<DiscussionSummary>> {
    try {
      const { data } = await httpClient.get<
        ApiResponse<PageResponse<DiscussionSummary>>
      >("/api/v1/community/discussions", {
        params: {
          postType: params?.postType || undefined,
          unansweredOnly: params?.unansweredOnly || false,
          sortBy: params?.sortBy || "NEWEST",
          page: params?.page ?? 0,
          size: params?.size ?? 20,
        },
      });
      const unwrapped = normalizePageResponse(unwrapApiData(data));
      if (
        (unwrapped.items?.length ?? 0) === 0 &&
        !params?.postType &&
        !params?.unansweredOnly
      ) {
        return {
          items: CURATED_DISCUSSIONS.map(toDiscussionSummary),
          page: 0,
          size: 20,
          totalElements: CURATED_DISCUSSIONS.length,
          totalPages: 1,
        };
      }
      return unwrapped;
    } catch {
      const items = CURATED_DISCUSSIONS.map(toDiscussionSummary).filter((d) => {
        if (params?.postType && d.postType !== params.postType) return false;
        if (params?.unansweredOnly && d.hasAcceptedAnswer) return false;
        return true;
      });
      return {
        items,
        page: 0,
        size: 20,
        totalElements: items.length,
        totalPages: 1,
      };
    }
  },

  async getDiscussionDetail(id: string): Promise<DiscussionDetail> {
    const demoMatch = CURATED_DISCUSSIONS.find((d) => d.id === id);
    if (demoMatch) return demoMatch;

    const { data } = await httpClient.get<ApiResponse<DiscussionDetail>>(
      `/api/v1/community/discussions/${encodeURIComponent(id)}`
    );
    return unwrapApiData(data);
  },

  async createDiscussion(input: CreateDiscussionInput): Promise<DiscussionDetail> {
    const { data } = await httpClient.post<ApiResponse<DiscussionDetail>>(
      "/api/v1/community/discussions",
      input
    );
    return unwrapApiData(data);
  },

  async acceptAnswer(postId: string, commentId: string): Promise<void> {
    await httpClient.patch(
      `/api/v1/community/discussions/${encodeURIComponent(postId)}/accept-answer`,
      { commentId }
    );
  },

  async listWorkshops(params?: {
    workshopType?: string;
    status?: string;
    freeOnly?: boolean;
  }): Promise<PageResponse<WorkshopItem>> {
    try {
      const { data } = await httpClient.get<ApiResponse<PageResponse<WorkshopItem>>>(
        "/api/v1/community/workshops",
        {
          params: {
            workshopType: params?.workshopType || undefined,
            status: params?.status || "UPCOMING",
            freeOnly: params?.freeOnly || false,
            page: 0,
            size: 12,
          },
        }
      );
      const unwrapped = normalizePageResponse(unwrapApiData(data));
      if (
        (unwrapped.items?.length ?? 0) === 0 &&
        !params?.workshopType &&
        !params?.freeOnly
      ) {
        return {
          items: CURATED_WORKSHOPS,
          page: 0,
          size: 12,
          totalElements: CURATED_WORKSHOPS.length,
          totalPages: 1,
        };
      }
      return unwrapped;
    } catch {
      const items = CURATED_WORKSHOPS.filter((w) => {
        if (params?.workshopType && w.workshopType !== params.workshopType) {
          return false;
        }
        if (params?.freeOnly && w.ticketPriceVnd > 0) return false;
        return true;
      });
      return {
        items,
        page: 0,
        size: 12,
        totalElements: items.length,
        totalPages: 1,
      };
    }
  },

  async registerWorkshop(
    workshopId: string
  ): Promise<WorkshopRegistrationResult> {
    const { data } = await httpClient.post<
      ApiResponse<WorkshopRegistrationResult>
    >(`/api/v1/community/workshops/${encodeURIComponent(workshopId)}/register`);
    return unwrapApiData(data);
  },

  async listComments(
    targetType: "EXPERT_ARTICLE" | "DISCUSSION_POST" | "WORKSHOP",
    targetId: string,
    page = 0,
    size = 30
  ): Promise<PageResponse<CommunityComment>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<CommunityComment>>
    >("/api/v1/community/comments", {
      params: { targetType, targetId, page, size },
    });
    return normalizePageResponse(unwrapApiData(data));
  },

  async createComment(input: CreateCommentInput): Promise<CommunityComment> {
    const { data } = await httpClient.post<ApiResponse<CommunityComment>>(
      "/api/v1/community/comments",
      input
    );
    return unwrapApiData(data);
  },

  async toggleReaction(
    input: ToggleReactionInput
  ): Promise<ReactionUpdatedResult> {
    const { data } = await httpClient.post<ApiResponse<ReactionUpdatedResult>>(
      "/api/v1/community/reactions",
      input
    );
    return unwrapApiData(data);
  },
};
