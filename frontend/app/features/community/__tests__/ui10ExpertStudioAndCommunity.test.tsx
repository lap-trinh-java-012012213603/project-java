import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { communityApi } from "@/features/community/api/communityApi";
import CommunityArticleDetailPage from "@/routes/customer/community/article-detail";
import CommunityDiscussionDetailPage from "@/routes/customer/community/discussion-detail";
import ExpertStudioPage from "@/routes/expert/studio";
import { useAuthStore } from "@/shared/stores/useAuthStore";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
});

describe("UI-10 Community Markdown/Reporting & Expert Studio", () => {
  it("renders Markdown headings/quotes in CommunityArticleDetailPage and submits content violation reports", async () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f111-1111-7222-8333-aaaaaaaaaaaa",
      email: "member@analoghub.vn",
      fullName: "Nguyễn Thành Viên",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(communityApi, "getArticleDetail").mockResolvedValue({
      id: "0194f222-1111-7222-8333-bbbbbbbbbbbb",
      slug: "push-tri-x-400",
      title: "Hướng dẫn Push Kodak Tri-X 400",
      category: "DARKROOM_TECHNIQUE",
      contentMarkdown: "## Nhiệt độ chuẩn\n\n> Giữ dung dịch D-76 ở **20°C**.",
      authorExpert: {
        userId: "0194f222-3333-7444-8555-cccccccccccc",
        fullName: "KTS. Đặng Quốc Bảo",
      },
      stats: {
        likeCount: 18,
        bookmarkCount: 9,
        commentCount: 0,
        likedByMe: false,
        bookmarkedByMe: false,
      },
      isDemo: false,
    });

    vi.spyOn(communityApi, "listComments").mockResolvedValue({
      items: [],
      page: 0,
      size: 30,
      totalElements: 0,
      totalPages: 0,
    });

    const reportSpy = vi
      .spyOn(communityApi, "submitReport")
      .mockResolvedValue({ reportId: "rep-1", status: "OPEN" });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/community/articles/push-tri-x-400"]}>
          <Routes>
            <Route
              path="/community/articles/:slugOrId"
              element={<CommunityArticleDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Nhiệt độ chuẩn" })).toBeTruthy();
      expect(screen.getByText("20°C").tagName).toBe("STRONG");
    });

    fireEvent.click(screen.getByRole("button", { name: /Báo cáo vi phạm/i }));
    fireEvent.change(
      screen.getByLabelText(/Chi tiết vi phạm/i),
      { target: { value: "Thông số thời gian pha hóa chất bị ghi nhầm tỉ lệ cần kiểm tra lại." } }
    );
    fireEvent.click(screen.getByRole("button", { name: /^Gửi báo cáo$/i }));

    await waitFor(() => {
      expect(reportSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          targetType: "EXPERT_ARTICLE",
          targetId: "0194f222-1111-7222-8333-bbbbbbbbbbbb",
        })
      );
    });
  });

  it("toggles 'Hữu ích' reaction on and off in CommunityDiscussionDetailPage", async () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f111-1111-7222-8333-aaaaaaaaaaaa",
      email: "member@analoghub.vn",
      fullName: "Nguyễn Thành Viên",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(communityApi, "getDiscussionDetail").mockResolvedValue({
      id: "0194f444-1111-7222-8333-aaaaaaaaaaaa",
      postType: "QUESTION_QA",
      title: "Hỏi cách đo sáng ngược nắng",
      bodyMarkdown: "Mình chụp **Nikon FM2n** hay bị tối mặt.",
      author: { userId: "u-2", fullName: "Lê Minh" },
      likeCount: 3,
      commentCount: 1,
      likedByMe: false,
      bookmarkedByMe: false,
      isDemo: false,
    });

    vi.spyOn(communityApi, "listComments").mockResolvedValue({
      items: [
        {
          id: "cmt-101",
          targetType: "DISCUSSION_POST",
          targetId: "0194f444-1111-7222-8333-aaaaaaaaaaaa",
          author: { userId: "u-3", fullName: "Trần Bảo" },
          content: "Hãy đo sáng vào vùng má khuất nắng rồi khóa tốc.",
          helpfulCount: 4,
          replies: [],
        },
      ],
      page: 0,
      size: 30,
      totalElements: 1,
      totalPages: 1,
    });

    const toggleSpy = vi.spyOn(communityApi, "toggleReaction").mockResolvedValue({
      targetType: "COMMENT",
      targetId: "cmt-101",
      reactionType: "HELPFUL",
      active: true,
      currentCount: 5,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/community/discussions/0194f444-1111-7222-8333-aaaaaaaaaaaa"]}>
          <Routes>
            <Route
              path="/community/discussions/:id"
              element={<CommunityDiscussionDetailPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Hữu ích \(4\)/i })).toBeTruthy();
    });

    const btn = screen.getByRole("button", { name: /Hữu ích/i });
    fireEvent.click(btn);
    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith({
        targetType: "COMMENT",
        targetId: "cmt-101",
        reactionType: "HELPFUL",
        active: true,
      });
    });

    fireEvent.click(btn);
    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith({
        targetType: "COMMENT",
        targetId: "cmt-101",
        reactionType: "HELPFUL",
        active: false,
      });
    });
  });

  it("renders Expert Studio 50/50 Markdown live preview, RAG sync banner, and checks in Workshop QR tickets", async () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f555-1111-7222-8333-aaaaaaaaaaaa",
      email: "expert@analoghub.vn",
      fullName: "KTS. Đặng Quốc Bảo",
      roles: ["CUSTOMER", "EXPERT"],
    });

    vi.spyOn(communityApi, "listWorkshops").mockResolvedValue({
      items: [
        {
          id: "ws-uuid-100",
          workshopType: "PHOTOWALK",
          title: "Photowalk Sài Gòn sáng Chủ nhật",
          descriptionMarkdown: "Dạo phố chụp phim Bưu điện - Bến Bạch Đằng",
          organizer: { userId: "u-exp", fullName: "KTS. Đặng Quốc Bảo" },
          locationAddress: "Bưu điện Thành phố, Quận 1",
          startTime: "2026-12-14T00:00:00Z",
          endTime: "2026-12-14T03:00:00Z",
          maxParticipants: 20,
          currentParticipants: 18,
          remainingSlots: 2,
          ticketPriceVnd: 0,
          status: "UPCOMING",
          isDemo: false,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });

    const checkinSpy = vi
      .spyOn(communityApi, "checkInWorkshopParticipant")
      .mockResolvedValue({
        registrationId: "reg-100",
        workshopId: "ws-uuid-100",
        participant: {
          userId: "u-guest",
          fullName: "Phạm Minh Tuấn",
          phone: "0909888777",
        },
        checkinCode: "AH-WALK-8899",
        status: "CHECKED_IN",
        checkedInAt: "2026-12-14T00:05:00Z",
      });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/expert"]}>
          <ExpertStudioPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(
      screen.getByText(/Tự động đồng bộ vào kho tri thức Trợ lý AI RAG sau khi xuất bản/i)
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: /1\. Chuẩn bị hóa chất D-76 Stock/i })
    ).toBeTruthy();

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Mở máy quét QR Check-in vé/i })
      ).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: /Mở máy quét QR Check-in vé/i }));
    fireEvent.change(screen.getByLabelText(/Nhập mã vé check-in thủ công/i), {
      target: { value: "AH-WALK-8899" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Xác nhận Check-in/i }));

    await waitFor(() => {
      expect(checkinSpy).toHaveBeenCalledWith("ws-uuid-100", "AH-WALK-8899");
      expect(screen.getByText(/Đã check-in: Phạm Minh Tuấn/i)).toBeTruthy();
    });
  });
});
