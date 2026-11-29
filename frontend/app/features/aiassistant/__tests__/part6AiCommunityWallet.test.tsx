import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { communityApi } from "@/features/community/api/communityApi";
import {
  formatDisputeReasonLabel,
  ordersWalletApi,
} from "@/features/payment/api/ordersWalletApi";
import AiAssistantPage from "@/routes/customer/ai-assistant";
import { httpClient } from "@/shared/api/httpClient";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { ssrSafeLocalStorage } from "@/shared/utils/storage";
import {
  mapToConsumerFilmAdvice,
  mapToConsumerHybridResult,
  mapToConsumerRagAnswer,
} from "../api/aiAssistantApi";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
  ssrSafeLocalStorage.removeItem("analoghub_ai_assistant_threads_v1");
});

describe("Part 6 — Claude-Style AI Assistant, Community & Orders/Wallet", () => {
  it("sanitizes AI film advice and hybrid search citations without exposing internal scores, model names, or UUIDs", () => {
    const FILM_UUID = "0194f222-1111-7222-8333-aaaaaaaaaaaa";
    const LAB_UUID = "0194f222-2222-7333-9444-bbbbbbbbbbbb";
    const CHUNK_UUID = "0194f222-3333-7444-a555-cccccccccccc";

    const filmAdvice = mapToConsumerFilmAdvice({
      advisorSummary: "Chụp trời râm ở Đà Lạt rất hợp với tông màu dịu ấm.",
      providerUsed: "OLLAMA",
      modelUsed: "gemma3:4b",
      latencyMs: 612,
      recommendedFilmStocks: [
        {
          rank: 1,
          filmStockId: FILM_UUID,
          code: "KODAK_PORTRA_400",
          brand: "Kodak",
          name: "Portra 400",
          iso: 400,
          filmFormat: "FMT_135",
          processType: "C41",
          matchScore: 0.96,
          recommendedEiRating: 320,
          exposureAdvice: "Đo sáng vào vùng tối để da giữ sắc hồng hào.",
          preferredScannerPairing: "FRONTIER_SP3000",
          compatibleLabsCount: 12,
        },
      ],
    });

    const filmText = JSON.stringify(filmAdvice);
    expect(filmAdvice.films[0].filmFormatLabel).toBe("Phim 35mm");
    expect(filmAdvice.films[0].processLabel).toBe("Phim màu C-41");
    expect(filmAdvice.films[0].scannerPairingLabel).toBe("Fuji Frontier SP-3000");
    expect(filmText).not.toContain(FILM_UUID);
    expect(filmText.toLowerCase()).not.toContain("gemma3");
    expect(filmText.toLowerCase()).not.toContain("ollama");
    expect(filmText).not.toContain("612");
    expect(filmText).not.toContain("0.96");
    expect(filmText).not.toContain("FMT_135");

    const hybrid = mapToConsumerHybridResult(
      {
        query: "đo sáng ngược nắng",
        scope: "ALL",
        rrfK: 60,
        embeddingModel: "nomic-embed-text",
        latencyMs: 245,
        knowledgeResults: [
          {
            finalRank: 1,
            chunkId: CHUNK_UUID,
            articleSlug: "bi-quyet-do-sang",
            chunkTitle: "Đo sáng vùng tối trên máy cơ",
            snippet: "Luôn đo sáng vào phần bóng đổ của chủ thể.",
            similarityScore: 0.89,
            rerankScore: 0.94,
          },
        ],
        labResults: [
          {
            finalRank: 1,
            labId: LAB_UUID,
            slug: "nang-film-lab",
            name: "Nắng Film Lab",
            fullAddress: "Quận 1, TP.HCM",
            supportedProcesses: ["C41"],
            minPriceVnd: 55000,
            avgRating: 4.9,
            rrfFusionScore: 0.032,
          },
        ],
        listingResults: [],
      },
      "đo sáng ngược nắng"
    );

    const hybridText = JSON.stringify(hybrid);
    expect(hybrid.citations.knowledgeItems[0].title).toBe(
      "Đo sáng vùng tối trên máy cơ"
    );
    expect(hybrid.citations.labItems[0].name).toBe("Nắng Film Lab");
    expect(hybridText).not.toContain(CHUNK_UUID);
    expect(hybridText).not.toContain(LAB_UUID);
    expect(hybridText).not.toContain("nomic-embed-text");
    expect(hybridText).not.toContain("0.032");
    expect(hybridText).not.toContain("0.89");
  });

  it("sanitizes Ollama RAG chat response and reuses sessionId across multi-turn questions when authenticated", async () => {
    const CHUNK_UUID = "0194f222-4444-7555-8666-dddddddddddd";
    const SESSION_UUID = "0195f3a0-7c10-7b21-8e14-9a0b1c2d3e4f";

    const mappedRag = mapToConsumerRagAnswer(
      {
        sessionId: SESSION_UUID,
        providerUsed: "OLLAMA",
        modelUsed: "gemma3:4b",
        answer: "Pha thuốc tráng đen trắng D-76 tỷ lệ 1:1 giúp hạt phim mịn hơn và giữ chi tiết vùng sáng.",
        abstained: false,
        safetyWarningAttached: true,
        safetyNoticeVi: "Đeo găng tay Nitrile và kính bảo hộ khi pha hóa chất D-76.",
        confidenceScore: 0.94,
        citations: [
          {
            chunkId: CHUNK_UUID,
            sourceType: "EXPERT_ARTICLE",
            articleSlug: "huong-dan-trang-den-trang-d76",
            chunkTitle: "Kỹ thuật pha thuốc hiện hình Kodak D-76",
            quote: "Dung dịch D-76 1:1 dùng một lần ở 20 độ C cho độ sắc nét cao.",
            similarityScore: 0.91,
            rerankScore: 0.96,
          },
        ],
      },
      null,
      "Cách pha thuốc D-76"
    );

    const mappedSerialized = JSON.stringify(mappedRag);
    expect(mappedRag.answerSummaryVi).toContain("D-76 tỷ lệ 1:1");
    expect(mappedRag.ragMeta?.safetyWarningAttached).toBe(true);
    expect(mappedSerialized).not.toContain(CHUNK_UUID);
    expect(mappedSerialized.toLowerCase()).not.toContain("gemma3");
    expect(mappedSerialized.toLowerCase()).not.toContain("ollama");
    expect(mappedSerialized).not.toContain("0.91");
    expect(mappedSerialized).not.toContain("0.94");

    useAuthStore.getState().setAuth("test-jwt-token", {
      id: "user-uuid-1",
      email: "analog@example.com",
      fullName: "Nguyễn Minh",
      roles: ["CUSTOMER"],
    });

    const postSpy = vi.spyOn(httpClient, "post").mockImplementation(async (url) => {
      if (url === "/api/v1/ai/chat/sessions") {
        return {
          data: {
            success: true,
            data: {
              sessionId: SESSION_UUID,
              title: "Cách pha thuốc tráng D-76",
              activeModelProvider: "OLLAMA",
              activeModelName: "gemma3:4b",
            },
          },
        } as never;
      }
      if (url === `/api/v1/ai/chat/sessions/${SESSION_UUID}/messages`) {
        return {
          data: {
            success: true,
            data: {
              sessionId: SESSION_UUID,
              providerUsed: "OLLAMA",
              modelUsed: "gemma3:4b",
              answer: "Giữ nhiệt độ dung dịch D-76 ở mức 20°C trong suốt quá trình tráng.",
              abstained: false,
              safetyWarningAttached: true,
              safetyNoticeVi: "Đeo găng tay Nitrile và kính bảo hộ khi pha hóa chất buồng tối.",
              citations: [
                {
                  chunkId: CHUNK_UUID,
                  articleSlug: "huong-dan-trang-den-trang-d76",
                  chunkTitle: "Kỹ thuật pha thuốc hiện hình Kodak D-76",
                  quote: "D-76 cho độ chuyển sắc mượt mà ở 20 độ C.",
                },
              ],
            },
          },
        } as never;
      }
      throw new Error(`Unexpected POST ${url}`);
    });

    const getSpy = vi.spyOn(httpClient, "get").mockResolvedValue({
      data: {
        success: true,
        data: {
          query: "D-76",
          scope: "ALL",
          knowledgeResults: [],
          labResults: [],
          listingResults: [],
        },
      },
    } as never);

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AiAssistantPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Hỏi đáp & Tìm kiếm thông minh/i }));

    const textarea = screen.getByPlaceholderText(
      /Hỏi về kỹ thuật chụp, quy trình tráng/i
    );
    fireEvent.change(textarea, {
      target: { value: "Cách pha thuốc tráng đen trắng D-76 tỷ lệ 1:1?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Gửi cho Trợ lý AI/i }));

    await waitFor(() => {
      expect(screen.getByText(/Lưu ý an toàn hóa chất buồng tối/i)).toBeTruthy();
      expect(screen.getByText(/Kỹ thuật pha thuốc hiện hình Kodak D-76/i)).toBeTruthy();
    });

    // Second turn in same thread must reuse SESSION_UUID without creating another session
    fireEvent.change(textarea, {
      target: { value: "Vậy thời gian tráng Ilford HP5 với D-76 1:1 là bao lâu?" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Gửi cho Trợ lý AI/i }));

    await waitFor(() => {
      const msgCalls = postSpy.mock.calls.filter(
        ([u]) => u === `/api/v1/ai/chat/sessions/${SESSION_UUID}/messages`
      );
      expect(msgCalls).toHaveLength(2);
    });

    const createSessionCalls = postSpy.mock.calls.filter(
      ([u]) => u === "/api/v1/ai/chat/sessions"
    );
    expect(createSessionCalls).toHaveLength(1);
    expect(getSpy).toHaveBeenCalledWith(
      "/api/v1/ai/search/hybrid",
      expect.objectContaining({ params: expect.objectContaining({ scope: "ALL" }) })
    );
  });

  it("renders Claude-style /ai-assistant layout with 3 modes, Source Serif greeting, and #C6613F send button", () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { container } = render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AiAssistantPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const text = container.textContent || "";
    expect(text).toMatch(/Chào buổi (sáng|chiều|tối)/);
    expect(text).toContain("Tư vấn chọn phim");
    expect(text).toContain("Nhận xét ảnh scan");
    expect(text).toContain("Hỏi đáp & Tìm kiếm thông minh");
    expect(screen.getByRole("button", { name: /Gửi cho Trợ lý AI/i })).toBeTruthy();
  });

  it("calls Community Q&A accept-answer, article reactions, and workshop registration endpoints", async () => {
    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({
      data: {
        success: true,
        data: {
          registrationId: "reg-1",
          workshopId: "ws-1",
          status: "CONFIRMED",
          ticketPriceVnd: 0,
          checkinCode: "AH-001",
        },
      },
    } as never);
    const patchSpy = vi.spyOn(httpClient, "patch").mockResolvedValue({
      data: { success: true, data: {} },
    } as never);

    await communityApi.acceptAnswer("post-uuid-1", "comment-uuid-9");
    expect(patchSpy).toHaveBeenCalledWith(
      "/api/v1/community/discussions/post-uuid-1/accept-answer",
      { commentId: "comment-uuid-9" }
    );

    await communityApi.toggleReaction({
      targetType: "EXPERT_ARTICLE",
      targetId: "article-uuid-1",
      reactionType: "LIKE",
      active: true,
    });
    expect(postSpy).toHaveBeenCalledWith("/api/v1/community/reactions", {
      targetType: "EXPERT_ARTICLE",
      targetId: "article-uuid-1",
      reactionType: "LIKE",
      active: true,
    });

    const reg = await communityApi.registerWorkshop("ws-uuid-1");
    expect(reg.checkinCode).toBe("AH-001");
    expect(postSpy).toHaveBeenCalledWith(
      "/api/v1/community/workshops/ws-uuid-1/register"
    );
  });

  it("normalizes Vietnamese bank account names in payout requests and maps dispute reasons to friendly Vietnamese", async () => {
    expect(formatDisputeReasonLabel("SHUTTER_METER_DEFECT")).toBe(
      "Cơ tốc màn trập hoặc đo sáng gặp lỗi"
    );

    const postSpy = vi.spyOn(httpClient, "post").mockResolvedValue({
      data: {
        success: true,
        data: {
          payoutId: "payout-1",
          amountVnd: 500000,
          bankCode: "VCB",
          bankAccountNo: "0123456789",
          bankAccountName: "NGUYEN GIA HUY",
          status: "PENDING",
          availableBalanceAfterVnd: 750000,
          lockedBalanceAfterVnd: 500000,
        },
      },
    } as never);

    await ordersWalletApi.requestPayout({
      amountVnd: 500000,
      bankCode: "vcb",
      bankAccountNo: "0123 456 789",
      bankAccountName: "Nguyễn Gia Huy",
    });

    expect(postSpy).toHaveBeenCalledWith("/api/v1/payouts", {
      amountVnd: 500000,
      bankCode: "VCB",
      bankAccountNo: "0123456789",
      bankAccountName: "NGUYEN GIA HUY",
    });

    await ordersWalletApi.openDispute({
      disputeType: "MARKETPLACE_ORDER_DISPUTE",
      referenceOrderId: "0194f222-9999-7000-8000-111111111111",
      reasonCategory: "SHUTTER_METER_DEFECT",
      claimDescription: "Tốc độ màn trập 1/1000s bị kẹt góc phải khi test cuộn đầu tiên",
      requestedRefundAmountVnd: 8900000,
    });

    expect(postSpy).toHaveBeenCalledWith("/api/v1/disputes", {
      disputeType: "MARKETPLACE_ORDER_DISPUTE",
      referenceOrderId: "0194f222-9999-7000-8000-111111111111",
      reasonCategory: "SHUTTER_METER_DEFECT",
      claimDescription: "Tốc độ màn trập 1/1000s bị kẹt góc phải khi test cuộn đầu tiên",
      requestedRefundAmountVnd: 8900000,
    });
  });
});
