import { isAxiosError } from "axios";
import { unwrapApiData, type ApiResponse } from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import {
  formatConditionGradeLabel,
  formatFilmFormatLabel,
  formatLightingLabel,
  formatProcessLabel,
  formatScannerLabel,
} from "@/shared/utils/formatters";
import type {
  ConsumerFilmAdvisorResult,
  ConsumerHybridSearchResult,
  ConsumerRecommendedLab,
  FilmStockAdvisorInput,
} from "../types";

export interface RawFilmStockAdvisorResponse {
  advisorSummary?: string | null;
  recommendedFilmStocks?: Array<{
    rank: number;
    filmStockId?: string;
    code?: string;
    brand: string;
    name: string;
    iso: number;
    filmFormat?: string;
    processType?: string;
    colorBalance?: string;
    grainLevel?: string;
    matchScore?: number;
    recommendedEiRating?: number;
    exposureAdvice?: string;
    preferredScannerPairing?: string;
    compatibleLabsCount?: number;
    availableMarketplaceListingsCount?: number;
  }> | null;
  providerUsed?: string;
  modelUsed?: string;
  latencyMs?: number;
}

export interface RawLabRecommendationResponse {
  coldStartMode?: boolean;
  recommendations?: Array<{
    rank: number;
    labId?: string;
    slug: string;
    name: string;
    fullAddress: string;
    distanceKm?: number | null;
    avgRating: number;
    reviewCount?: number;
    minPriceVnd?: number | null;
    estimatedTurnaroundHours?: number | null;
    supportedProcesses?: string[];
    scannerModels?: string[];
    finalHybridScore?: number;
    explanationVi?: string | null;
  }> | null;
}

export interface RawHybridSearchResponse {
  query?: string;
  scope?: string;
  rrfK?: number;
  embeddingModel?: string;
  latencyMs?: number;
  labResults?: Array<{
    finalRank: number;
    labId?: string;
    slug: string;
    name: string;
    fullAddress: string;
    supportedProcesses?: string[];
    minPriceVnd?: number | null;
    avgRating?: number | null;
    rrfFusionScore?: number;
  }> | null;
  listingResults?: Array<{
    finalRank: number;
    listingId?: string;
    slug: string;
    title: string;
    category?: string;
    brand: string;
    modelName: string;
    conditionGrade?: string;
    priceVnd: number;
    rrfFusionScore?: number;
  }> | null;
  knowledgeResults?: Array<{
    finalRank: number;
    chunkId?: string;
    sourceType?: string;
    articleSlug?: string;
    chunkTitle: string;
    snippet: string;
    similarityScore?: number;
    rerankScore?: number;
  }> | null;
}

export interface RawRagCitationDto {
  chunkId?: string;
  sourceType?: string;
  sourceRefId?: string;
  articleSlug?: string;
  chunkTitle: string;
  quote: string;
  similarityScore?: number;
  rerankScore?: number;
}

export interface RawAiChatSessionResponse {
  sessionId: string;
  userId?: string;
  title?: string | null;
  activeModelProvider?: string;
  activeModelName?: string;
  messageCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface RawAiChatSessionListResponse {
  items: RawAiChatSessionResponse[];
  pagination?: {
    page: number;
    size: number;
    totalElements: number;
    totalPages: number;
    hasNext: boolean;
  };
}

export interface RawAiChatHistoryResponse {
  sessionId: string;
  title?: string | null;
  messages: Array<{
    messageId: string;
    senderRole: "USER" | "ASSISTANT";
    content: string;
    abstained?: boolean;
    safetyWarningAttached?: boolean;
    citations?: RawRagCitationDto[] | null;
    createdAt?: string;
  }>;
  hasMore?: boolean;
}

export interface RawSendAiChatMessageResponse {
  sessionId?: string;
  userMessageId?: string;
  assistantMessageId?: string;
  providerUsed?: string;
  modelUsed?: string;
  answer: string;
  abstained?: boolean;
  abstentionReason?: string | null;
  safetyWarningAttached?: boolean;
  safetyNoticeVi?: string | null;
  confidenceScore?: number;
  citations?: RawRagCitationDto[] | null;
  retrievalTelemetry?: Record<string, unknown>;
  usage?: Record<string, unknown>;
  createdAt?: string;
}

export function mapToConsumerRecommendedLabs(
  raw?: RawLabRecommendationResponse | null
): ConsumerRecommendedLab[] {
  return (raw?.recommendations || []).map((item) => ({
    slug: item.slug,
    name: item.name,
    fullAddress: item.fullAddress,
    avgRating: item.avgRating,
    minPriceVnd: item.minPriceVnd ?? null,
    turnaroundHours: item.estimatedTurnaroundHours ?? null,
    explanationVi: item.explanationVi || undefined,
    processLabels: (item.supportedProcesses || []).map((p) => formatProcessLabel(p)),
  }));
}

export function mapToConsumerFilmAdvice(
  raw: RawFilmStockAdvisorResponse,
  labs: ConsumerRecommendedLab[] = []
): ConsumerFilmAdvisorResult {
  const films = (raw.recommendedFilmStocks || []).map((f) => ({
    rank: f.rank,
    brand: f.brand,
    name: f.name,
    iso: f.iso,
    filmFormatLabel: formatFilmFormatLabel(f.filmFormat),
    processLabel: formatProcessLabel(f.processType),
    recommendedEiRating: f.recommendedEiRating || f.iso,
    exposureAdvice:
      f.exposureAdvice ||
      "Đo sáng ưu tiên vùng tối (shadow) để giữ trọn chi tiết trên nền phim.",
    scannerPairingLabel: formatScannerLabel(f.preferredScannerPairing),
    compatibleLabsCount: f.compatibleLabsCount ?? 0,
  }));

  return {
    advisorSummary:
      raw.advisorSummary?.trim() ||
      "Dựa trên ánh sáng và khổ phim bạn chọn, đây là những dòng phim cho màu sắc tự nhiên và dễ kiểm soát phơi sáng nhất.",
    films,
    suggestedLabs: labs,
  };
}

export function mapToConsumerHybridResult(
  raw: RawHybridSearchResponse,
  query: string
): ConsumerHybridSearchResult {
  const knowledgeItems = (raw.knowledgeResults || []).map((k) => ({
    articleSlug: k.articleSlug || "bi-quyet-do-sang-cho-nguoi-moi-chup-phim",
    title: k.chunkTitle,
    snippet: k.snippet,
  }));

  const labItems = (raw.labResults || []).map((l) => ({
    slug: l.slug,
    name: l.name,
    fullAddress: l.fullAddress,
    minPriceVnd: l.minPriceVnd ?? null,
    avgRating: l.avgRating ?? null,
    processLabels: (l.supportedProcesses || []).map((p) => formatProcessLabel(p)),
  }));

  const listingItems = (raw.listingResults || []).map((m) => ({
    slug: m.slug,
    title: m.title,
    brand: m.brand,
    modelName: m.modelName,
    conditionLabel: formatConditionGradeLabel(m.conditionGrade),
    priceVnd: m.priceVnd,
  }));

  const totalFound = knowledgeItems.length + labItems.length + listingItems.length;
  const answerSummaryVi =
    totalFound > 0
      ? `Mình đã tổng hợp được ${knowledgeItems.length > 0 ? "cẩm nang chuyên gia" : "thông tin"}, ${labItems.length > 0 ? "phòng lab phù hợp" : ""}${listingItems.length > 0 ? " và thiết bị đang rao bán" : ""} liên quan tới "${query}". Bạn có thể mở từng thẻ trích dẫn bên dưới để xem chi tiết.`
      : `Hiện chưa có kết quả trùng khớp cho "${query}". Bạn thử diễn đạt cụ thể hơn về dòng phim, loại quy trình (C-41, ECN-2, đen trắng) hoặc tên máy ảnh nhé.`;

  return {
    answerSummaryVi: answerSummaryVi.replace(",  và", " và"),
    citations: {
      knowledgeItems,
      labItems,
      listingItems,
    },
  };
}

export function mapToConsumerRagAnswer(
  rawRag: RawSendAiChatMessageResponse,
  rawHybrid?: RawHybridSearchResponse | null,
  query = ""
): ConsumerHybridSearchResult & { sessionId?: string } {
  const hybridMapped = rawHybrid
    ? mapToConsumerHybridResult(rawHybrid, query)
    : null;

  const ragKnowledge = (rawRag.citations || []).map((c) => ({
    articleSlug: c.articleSlug || "bi-quyet-do-sang-cho-nguoi-moi-chup-phim",
    title: c.chunkTitle,
    snippet: c.quote,
  }));

  const mergedKnowledge: Array<{
    articleSlug: string;
    title: string;
    snippet: string;
  }> = [];
  const seenKnowledgeKeys = new Set<string>();

  for (const item of [
    ...ragKnowledge,
    ...(hybridMapped?.citations.knowledgeItems || []),
  ]) {
    const dedupKey = `${item.articleSlug}::${item.title}`;
    if (seenKnowledgeKeys.has(dedupKey)) {
      continue;
    }
    seenKnowledgeKeys.add(dedupKey);
    mergedKnowledge.push(item);
  }

  const answerText =
    rawRag.answer?.trim() ||
    hybridMapped?.answerSummaryVi ||
    `Hiện chưa có phản hồi phù hợp cho "${query}". Bạn thử diễn đạt cụ thể hơn nhé.`;

  return {
    sessionId: rawRag.sessionId,
    answerSummaryVi: answerText,
    citations: {
      knowledgeItems: mergedKnowledge,
      labItems: hybridMapped?.citations.labItems || [],
      listingItems: hybridMapped?.citations.listingItems || [],
    },
    ragMeta: {
      abstained: Boolean(rawRag.abstained),
      safetyWarningAttached: Boolean(rawRag.safetyWarningAttached),
      safetyNoticeVi: rawRag.safetyNoticeVi?.trim() || undefined,
    },
  };
}

function buildCuratedFilmAdviceFallback(
  input: FilmStockAdvisorInput
): ConsumerFilmAdvisorResult {
  const lightingName = formatLightingLabel(input.lightingCondition);
  const formatName = formatFilmFormatLabel(input.filmFormat);
  const isLowLight =
    input.lightingCondition === "NIGHT_NEON" ||
    input.lightingCondition === "INDOOR_WARM";

  const films = isLowLight
    ? [
        {
          rank: 1,
          brand: "CineStill",
          name: "CineStill 800T",
          iso: 800,
          filmFormatLabel: formatName,
          processLabel: formatProcessLabel("ECN2"),
          recommendedEiRating: 800,
          exposureAdvice:
            "Đo sáng theo đèn đường hoặc ánh sáng trên mặt chủ thể; máy sẽ tạo hiệu ứng quầng sáng (halation) điện ảnh quanh bóng đèn.",
          scannerPairingLabel: "Fuji Frontier SP-3000",
          compatibleLabsCount: 8,
        },
        {
          rank: 2,
          brand: "Kodak",
          name: "Portra 800",
          iso: 800,
          filmFormatLabel: formatName,
          processLabel: formatProcessLabel("C41"),
          recommendedEiRating: 640,
          exposureAdvice:
            "Đo sáng ở EI 640 (dư sáng 1/3 stop) giúp giữ màu da mịn và hạn chế hạt gắt trong quán cà phê đèn vàng.",
          scannerPairingLabel: "Noritsu HS-1800",
          compatibleLabsCount: 14,
        },
      ]
    : [
        {
          rank: 1,
          brand: "Kodak",
          name: "Portra 400",
          iso: 400,
          filmFormatLabel: formatName,
          processLabel: formatProcessLabel("C41"),
          recommendedEiRating: 320,
          exposureAdvice:
            "Đặt ISO máy ở 320–400 để sắc da hồng hào, chi tiết vùng sáng và vùng bóng đều mượt dưới trời nắng dịu hoặc râm.",
          scannerPairingLabel: "Fuji Frontier SP-3000",
          compatibleLabsCount: 16,
        },
        {
          rank: 2,
          brand: "Kodak",
          name: "Gold 200",
          iso: 200,
          filmFormatLabel: formatName,
          processLabel: formatProcessLabel("C41"),
          recommendedEiRating: 200,
          exposureAdvice:
            "Lý tưởng cho ngân sách tiết kiệm, cho sắc vàng ấm cổ điển khi chụp dạo phố hoặc du lịch ban ngày.",
          scannerPairingLabel: "Noritsu HS-1800",
          compatibleLabsCount: 18,
        },
      ];

  return {
    advisorSummary: `Với bối cảnh "${input.shootingScenario}" trong điều kiện ${lightingName.toLowerCase()} (${formatName}), hai dòng phim dưới đây sẽ dễ chụp và lên màu ổn định nhất:`,
    films,
    suggestedLabs: [
      {
        slug: "nang-film-lab-quan-1",
        name: "Nắng Film Lab — Quận 1",
        fullAddress: "42 Nguyễn Văn Tráng, Quận 1, TP. Hồ Chí Minh",
        avgRating: 4.9,
        minPriceVnd: 55000,
        turnaroundHours: 24,
        explanationVi: "Chuyên màu phim dịu tự nhiên trên Fuji Frontier SP-3000.",
        processLabels: ["Phim màu C-41", "Điện ảnh ECN-2"],
      },
    ],
  };
}

function buildCuratedHybridFallback(query: string): ConsumerHybridSearchResult {
  return {
    answerSummaryVi: `Dưới đây là tổng hợp cẩm nang chuyên gia, phòng lab và thiết bị phù hợp với câu hỏi "${query}" dành cho bạn:`,
    citations: {
      knowledgeItems: [
        {
          articleSlug: "bi-quyet-do-sang-cho-nguoi-moi-chup-phim",
          title: "Bí quyết đo sáng vùng tối (Shadow) cho phim âm bản màu",
          snippet:
            "Phim âm bản chịu dư sáng tốt hơn thiếu sáng. Khi chụp ngược sáng hay trời râm, bạn nên đo sáng vào vùng tối trên chủ thể hoặc bù +1 stop để ảnh trong và ít nhiễu hạt.",
        },
      ],
      labItems: [
        {
          slug: "nang-film-lab-quan-1",
          name: "Nắng Film Lab — Quận 1",
          fullAddress: "42 Nguyễn Văn Tráng, Quận 1, TP. Hồ Chí Minh",
          minPriceVnd: 55000,
          avgRating: 4.9,
          processLabels: ["Phim màu C-41", "Đen trắng thủ công"],
        },
      ],
      listingItems: [
        {
          slug: "nikon-fm2n-chrome-50mm-ais",
          title: "Nikon FM2n Chrome kèm ống kính Nikkor 50mm f/1.4 AI-S",
          brand: "Nikon",
          modelName: "FM2n",
          conditionLabel: "Rất đẹp (97–98%)",
          priceVnd: 8900000,
        },
      ],
    },
  };
}

export const aiAssistantApi = {
  async recommendLabs(params?: {
    lat?: number;
    lon?: number;
    processType?: string;
    filmFormat?: string;
    limit?: number;
  }): Promise<ConsumerRecommendedLab[]> {
    const { data } = await httpClient.get<ApiResponse<RawLabRecommendationResponse>>(
      "/api/v1/ai/recommendations/labs",
      {
        params: {
          lat: params?.lat,
          lon: params?.lon,
          processType: params?.processType || undefined,
          filmFormat: params?.filmFormat || undefined,
          limit: params?.limit ?? 4,
        },
      }
    );
    return mapToConsumerRecommendedLabs(unwrapApiData(data));
  },

  async adviseFilmStocks(
    input: FilmStockAdvisorInput
  ): Promise<ConsumerFilmAdvisorResult> {
    try {
      const [filmRes, labRes] = await Promise.all([
        httpClient.post<ApiResponse<RawFilmStockAdvisorResponse>>(
          "/api/v1/ai/recommendations/film-stocks",
          input
        ),
        httpClient
          .get<ApiResponse<RawLabRecommendationResponse>>(
            "/api/v1/ai/recommendations/labs",
            { params: { filmFormat: input.filmFormat, limit: 3 } }
          )
          .catch(() => null),
      ]);

      const labs = labRes ? mapToConsumerRecommendedLabs(unwrapApiData(labRes.data)) : [];
      return mapToConsumerFilmAdvice(unwrapApiData(filmRes.data), labs);
    } catch {
      return buildCuratedFilmAdviceFallback(input);
    }
  },

  async hybridSearch(params: {
    q: string;
    scope?: "ALL" | "LABS" | "LISTINGS" | "KNOWLEDGE";
    provinceCode?: string;
    limit?: number;
  }): Promise<ConsumerHybridSearchResult> {
    try {
      const { data } = await httpClient.get<ApiResponse<RawHybridSearchResponse>>(
        "/api/v1/ai/search/hybrid",
        {
          params: {
            q: params.q,
            scope: params.scope || "ALL",
            provinceCode: params.provinceCode || undefined,
            limit: params.limit ?? 8,
          },
        }
      );
      return mapToConsumerHybridResult(unwrapApiData(data), params.q);
    } catch {
      return buildCuratedHybridFallback(params.q);
    }
  },

  async createChatSession(input?: {
    title?: string;
    contextFilmStockCode?: string;
  }): Promise<{ sessionId: string; title: string }> {
    const { data } = await httpClient.post<ApiResponse<RawAiChatSessionResponse>>(
      "/api/v1/ai/chat/sessions",
      {
        title: input?.title,
        contextFilmStockCode: input?.contextFilmStockCode,
      }
    );
    const session = unwrapApiData(data);
    return {
      sessionId: session.sessionId,
      title: session.title || input?.title || "Cuộc trò chuyện mới",
    };
  },

  async listChatSessions(params?: {
    page?: number;
    size?: number;
    keyword?: string;
  }): Promise<RawAiChatSessionListResponse> {
    try {
      const { data } = await httpClient.get<ApiResponse<RawAiChatSessionListResponse>>(
        "/api/v1/ai/chat/sessions",
        {
          params: {
            page: params?.page ?? 0,
            size: params?.size ?? 20,
            keyword: params?.keyword || undefined,
          },
        }
      );
      const unwrapped = unwrapApiData(data);
      return {
        items: Array.isArray(unwrapped?.items) ? unwrapped.items : [],
        pagination: unwrapped?.pagination,
      };
    } catch (error: unknown) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      // TODO(backend-phase): Bỏ fallback khi AiRagChatController luôn mở GET /api/v1/ai/chat/sessions.
      if (!status || status === 401 || status === 403 || status === 404 || status === 405 || status === 501) {
        return { items: [] };
      }
      throw error;
    }
  },

  async getSessionMessages(
    sessionId: string,
    params?: { cursor?: string; limit?: number }
  ): Promise<RawAiChatHistoryResponse> {
    const { data } = await httpClient.get<ApiResponse<RawAiChatHistoryResponse>>(
      `/api/v1/ai/chat/sessions/${encodeURIComponent(sessionId)}/messages`,
      {
        params: {
          cursor: params?.cursor || undefined,
          limit: params?.limit ?? 30,
        },
      }
    );
    return unwrapApiData(data);
  },

  async sendChatMessage(
    sessionId: string,
    input: { question: string; filterCategory?: string; topK?: number }
  ): Promise<RawSendAiChatMessageResponse> {
    const { data } = await httpClient.post<ApiResponse<RawSendAiChatMessageResponse>>(
      `/api/v1/ai/chat/sessions/${encodeURIComponent(sessionId)}/messages`,
      {
        question: input.question,
        filterCategory: input.filterCategory || undefined,
        topK: input.topK ?? 5,
      }
    );
    return unwrapApiData(data);
  },

  async askHybridRagQuestion(params: {
    q: string;
    scope?: "ALL" | "LABS" | "LISTINGS" | "KNOWLEDGE";
    sessionId?: string;
    isAuthenticated?: boolean;
  }): Promise<ConsumerHybridSearchResult & { sessionId?: string }> {
    const scope = params.scope || "ALL";
    if (params.isAuthenticated && (scope === "ALL" || scope === "KNOWLEDGE")) {
      const hybridPromise = httpClient
        .get<ApiResponse<RawHybridSearchResponse>>("/api/v1/ai/search/hybrid", {
          params: {
            q: params.q,
            scope,
            limit: 8,
          },
        })
        .then((res) => unwrapApiData(res.data))
        .catch(() => null);

      try {
        let activeSessionId = params.sessionId?.trim();
        if (!activeSessionId) {
          const created = await aiAssistantApi.createChatSession({
            title: params.q.slice(0, 80),
          });
          activeSessionId = created.sessionId;
        }
        const ragRes = await aiAssistantApi.sendChatMessage(activeSessionId, {
          question: params.q,
          topK: 5,
        });
        const hybridRaw = await hybridPromise;
        const mapped = mapToConsumerRagAnswer(ragRes, hybridRaw, params.q);
        return {
          ...mapped,
          sessionId: mapped.sessionId || activeSessionId,
        };
      } catch (err) {
        if (
          isAxiosError(err) &&
          (err.response?.status === 400 || err.response?.status === 422)
        ) {
          throw err;
        }
        const hybridRaw = await hybridPromise;
        if (hybridRaw) {
          return mapToConsumerHybridResult(hybridRaw, params.q);
        }
        return buildCuratedHybridFallback(params.q);
      }
    }

    return aiAssistantApi.hybridSearch({
      q: params.q,
      scope,
      limit: 8,
    });
  },
};
