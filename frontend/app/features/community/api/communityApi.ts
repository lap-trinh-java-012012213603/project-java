import axios from "axios";
import type { PresignedImageUpload } from "@/features/marketplace/types";
import {
  normalizePageResponse,
  unwrapApiData,
  type ApiResponse,
  type PageResponse,
} from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import { uploadFileToPresignedUrl } from "@/shared/utils/presignedUpload";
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
  ContentReportResult,
  CreateArticleInput,
  CreateCommentInput,
  CreateDiscussionInput,
  CreateWorkshopInput,
  DiscussionDetail,
  DiscussionSummary,
  ReactionUpdatedResult,
  SubmitContentReportInput,
  ToggleReactionInput,
  UpdateArticleInput,
  WorkshopCheckInResult,
  WorkshopItem,
  WorkshopRegistrationResult,
} from "../types";

export const communityApi = {
  async listArticles(params?: {
    category?: string;
    authorExpertId?: string;
    keyword?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<ArticleSummary>> {
    const page = params?.page ?? 0;
    const size = params?.size ?? 9;
    try {
      const { data } = await httpClient.get<ApiResponse<PageResponse<ArticleSummary>>>(
        "/api/v1/community/articles",
        {
          params: {
            category: params?.category || undefined,
            authorExpertId: params?.authorExpertId || undefined,
            keyword: params?.keyword || undefined,
            page,
            size,
          },
        }
      );
      const unwrapped = normalizePageResponse(unwrapApiData(data));
      if (
        (unwrapped.items?.length ?? 0) === 0 &&
        !params?.category &&
        !params?.keyword &&
        !params?.authorExpertId
      ) {
        const all = CURATED_ARTICLES.map(toArticleSummary);
        return {
          items: all.slice(page * size, (page + 1) * size),
          page,
          size,
          totalElements: all.length,
          totalPages: Math.max(1, Math.ceil(all.length / size)),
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
        items: items.slice(page * size, (page + 1) * size),
        page,
        size,
        totalElements: items.length,
        totalPages: Math.max(1, Math.ceil(items.length / size)),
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
    const payload = {
      title: input.title,
      contentMarkdown: input.contentMarkdown,
      category: input.category,
      coverImageKey: input.coverImageKey ?? input.coverImageS3Key ?? undefined,
      publishNow: input.publishNow ?? input.publishImmediately ?? true,
    };
    const { data } = await httpClient.post<ApiResponse<ArticleDetail>>(
      "/api/v1/community/articles",
      payload
    );
    return unwrapApiData(data);
  },

  async updateArticle(id: string, input: UpdateArticleInput): Promise<ArticleDetail> {
    const { data } = await httpClient.put<ApiResponse<ArticleDetail>>(
      `/api/v1/community/articles/${encodeURIComponent(id)}`,
      input
    );
    return unwrapApiData(data);
  },

  async deleteArticle(id: string): Promise<void> {
    await httpClient.delete(`/api/v1/community/articles/${encodeURIComponent(id)}`);
  },

  async uploadArticleCoverToS3(
    file: File
  ): Promise<{ objectKey: string; previewUrl: string }> {
    // TODO(backend-phase): Switch fallback from listing presign when dedicated /community/articles/cover/presign is exposed
    let presigned: PresignedImageUpload;
    try {
      const { data } = await httpClient.post<ApiResponse<PresignedImageUpload>>(
        "/api/v1/community/articles/cover/presign",
        {
          fileName: file.name,
          contentType: file.type || "image/jpeg",
          fileSizeBytes: file.size,
        }
      );
      presigned = unwrapApiData(data);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const { data } = await httpClient.post<ApiResponse<PresignedImageUpload>>(
          "/api/v1/marketplace/listings/images/presign",
          {
            fileName: file.name,
            contentType: file.type || "image/jpeg",
            fileSizeBytes: file.size,
          }
        );
        presigned = unwrapApiData(data);
      } else {
        throw err;
      }
    }

    await uploadFileToPresignedUrl(presigned.uploadPutUrl, file);
    return {
      objectKey: presigned.objectKey,
      previewUrl: presigned.publicPreviewUrl,
    };
  },

  async listDiscussions(params?: {
    postType?: string;
    unansweredOnly?: boolean;
    sortBy?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<DiscussionSummary>> {
    const page = params?.page ?? 0;
    const size = params?.size ?? 10;
    try {
      const { data } = await httpClient.get<
        ApiResponse<PageResponse<DiscussionSummary>>
      >("/api/v1/community/discussions", {
        params: {
          postType: params?.postType || undefined,
          unansweredOnly: params?.unansweredOnly || false,
          sortBy: params?.sortBy || "NEWEST",
          page,
          size,
        },
      });
      const unwrapped = normalizePageResponse(unwrapApiData(data));
      if (
        (unwrapped.items?.length ?? 0) === 0 &&
        !params?.postType &&
        !params?.unansweredOnly
      ) {
        const all = CURATED_DISCUSSIONS.map(toDiscussionSummary);
        return {
          items: all.slice(page * size, (page + 1) * size),
          page,
          size,
          totalElements: all.length,
          totalPages: Math.max(1, Math.ceil(all.length / size)),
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
        items: items.slice(page * size, (page + 1) * size),
        page,
        size,
        totalElements: items.length,
        totalPages: Math.max(1, Math.ceil(items.length / size)),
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
    page?: number;
    size?: number;
  }): Promise<PageResponse<WorkshopItem>> {
    const page = params?.page ?? 0;
    const size = params?.size ?? 8;
    try {
      const { data } = await httpClient.get<ApiResponse<PageResponse<WorkshopItem>>>(
        "/api/v1/community/workshops",
        {
          params: {
            workshopType: params?.workshopType || undefined,
            status: params?.status || "UPCOMING",
            freeOnly: params?.freeOnly || false,
            page,
            size,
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
          items: CURATED_WORKSHOPS.slice(page * size, (page + 1) * size),
          page,
          size,
          totalElements: CURATED_WORKSHOPS.length,
          totalPages: Math.max(1, Math.ceil(CURATED_WORKSHOPS.length / size)),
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
        items: items.slice(page * size, (page + 1) * size),
        page,
        size,
        totalElements: items.length,
        totalPages: Math.max(1, Math.ceil(items.length / size)),
      };
    }
  },

  async createWorkshop(input: CreateWorkshopInput): Promise<WorkshopItem> {
    const { data } = await httpClient.post<ApiResponse<WorkshopItem>>(
      "/api/v1/community/workshops",
      input
    );
    return unwrapApiData(data);
  },

  async registerWorkshop(
    workshopId: string
  ): Promise<WorkshopRegistrationResult> {
    const { data } = await httpClient.post<
      ApiResponse<WorkshopRegistrationResult>
    >(`/api/v1/community/workshops/${encodeURIComponent(workshopId)}/register`);
    return unwrapApiData(data);
  },

  async checkInWorkshopParticipant(
    workshopId: string,
    checkinCode: string
  ): Promise<WorkshopCheckInResult> {
    const { data } = await httpClient.post<ApiResponse<WorkshopCheckInResult>>(
      `/api/v1/community/workshops/${encodeURIComponent(workshopId)}/checkin`,
      { checkinCode: checkinCode.trim() }
    );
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

  async submitReport(
    input: SubmitContentReportInput
  ): Promise<ContentReportResult> {
    const { data } = await httpClient.post<ApiResponse<ContentReportResult>>(
      "/api/v1/community/reports",
      {
        targetType: input.targetType,
        targetId: input.targetId,
        reasonCode: input.reasonCode,
        details: input.details.trim(),
      }
    );
    return unwrapApiData(data);
  },
};
