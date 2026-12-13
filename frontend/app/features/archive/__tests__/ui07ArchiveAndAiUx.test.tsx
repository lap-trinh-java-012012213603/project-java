import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { aiAssistantApi } from "@/features/aiassistant/api/aiAssistantApi";
import { archiveApi } from "@/features/archive/api/archiveApi";
import { CURATED_ARCHIVE_ROLLS } from "@/features/archive/data/curatedArchiveFallback";
import AiAssistantPage from "@/routes/customer/ai-assistant";
import ArchiveOverviewPage from "@/routes/customer/archive/index";
import ArchiveRollDetailPage from "@/routes/customer/archive/roll-detail";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { ssrSafeLocalStorage } from "@/shared/utils/storage";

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

describe("UI-07 Archive Aspect Ratios, Album Sharing/Editing & AI Markdown + Thumbnail Grid", () => {
  beforeEach(() => {
    window.localStorage.clear();
    ssrSafeLocalStorage.removeItem("analoghub_ai_assistant_threads_v1");
    useAuthStore.getState().logout();
    vi.restoreAllMocks();
  });

  it("shows ErrorRetryState on archive network failure and lets user edit & share PUBLIC albums", async () => {
    useAuthStore.getState().setAuth("jwt-user-01", {
      id: "u-01",
      email: "quochuy@analoghub.vn",
      fullName: "Nguyễn Quốc Huy",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(archiveApi, "listAlbums").mockRejectedValue(new Error("Network error"));
    vi.spyOn(archiveApi, "listRolls").mockRejectedValue(new Error("Network error"));

    const { unmount } = renderWithRouter(<ArchiveOverviewPage />, ["/archive"]);

    await waitFor(
      () => {
        expect(screen.getByText("Không thể tải Kho ảnh số của bạn")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Thử tải lại" })).toBeTruthy();
      },
      { timeout: 4000 }
    );
    unmount();

    // Now test Album edit & copy share link for PUBLIC album
    vi.spyOn(archiveApi, "listAlbums").mockResolvedValue([
      {
        id: "alb-01",
        title: "Sài Gòn mùa mưa",
        description: "Bộ ảnh 35mm",
        visibility: "PUBLIC",
        createdAt: "2026-11-10T08:00:00Z",
      },
    ]);
    vi.spyOn(archiveApi, "listRolls").mockResolvedValue([]);
    const updateSpy = vi.spyOn(archiveApi, "updateAlbum").mockResolvedValue({
      id: "alb-01",
      title: "Sài Gòn chiều mưa 2026",
      description: "Bộ ảnh 35mm",
      visibility: "PUBLIC",
    });

    renderWithRouter(<ArchiveOverviewPage />, ["/archive"]);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /Bộ sưu tập \(Album\)/i })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("tab", { name: /Bộ sưu tập \(Album\)/i }));

    await waitFor(() => {
      expect(screen.getByText("Sài Gòn mùa mưa")).toBeTruthy();
      expect(screen.getByText("Sao chép liên kết chia sẻ")).toBeTruthy();
    });

    // Open Edit Album modal and save
    fireEvent.click(screen.getByRole("button", { name: "Sửa album Sài Gòn mùa mưa" }));
    fireEvent.change(screen.getByLabelText(/Tên bộ sưu tập/i), {
      target: { value: "Sài Gòn chiều mưa 2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        "alb-01",
        expect.objectContaining({ title: "Sài Gòn chiều mưa 2026", visibility: "PUBLIC" })
      );
    });
  });

  it("preserves natural photo aspect ratios (object-contain, no aspect-[3/4] crop) and supports multi-select on Roll Detail", async () => {
    const demoRoll = CURATED_ARCHIVE_ROLLS[0];

    const { container } = renderWithRouter(
      <Routes>
        <Route path="/archive/rolls/:rollId" element={<ArchiveRollDetailPage />} />
      </Routes>,
      [`/archive/rolls/${demoRoll.id}`]
    );

    await waitFor(() => {
      expect(screen.getByText(demoRoll.rollTitle)).toBeTruthy();
    });

    // Ensure landscape 35mm images are not forced into aspect-[3/4] object-cover crop
    expect(container.innerHTML).not.toContain("aspect-[3/4]");
    const imgs = container.querySelectorAll("img");
    expect(imgs.length).toBeGreaterThan(0);
    expect(imgs[0].className).toContain("object-contain");

    // Enable multi-select mode and select 2 frames
    fireEvent.click(screen.getByRole("button", { name: /Chọn nhiều khung hình/i }));
    expect(screen.getByRole("region", { name: "Thanh thao tác chọn nhiều khung hình" })).toBeTruthy();

    const frameBtn1 = screen.getByRole("button", { name: "Chọn khung #01" });
    const frameBtn2 = screen.getByRole("button", { name: "Chọn khung #02" });
    fireEvent.click(frameBtn1);
    fireEvent.click(frameBtn2);

    expect(screen.getByText(/Đã chọn 2 \/ /i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Tải 2 ảnh đã chọn/i })).toBeTruthy();
  });

  it("renders AI answers as formatted Markdown and provides visual thumbnail grid in Scan Critique mode", async () => {
    vi.spyOn(aiAssistantApi, "askHybridRagQuestion").mockResolvedValue({
      answerSummaryVi: "## So sánh nhanh\n\n- **C-41**: Phim màu phổ thông\n- **ECN-2**: Có lớp *Remjet*",
      citations: {
        knowledgeItems: [],
        labItems: [],
        listingItems: [],
      },
    });

    const { container } = renderWithRouter(<AiAssistantPage />, ["/ai-assistant"]);

    // Switch to Scan Critique mode -> visual thumbnail grid listbox must render
    fireEvent.click(screen.getByRole("button", { name: /Nhận xét ảnh scan/i }));
    await waitFor(() => {
      expect(screen.getByRole("listbox", { name: "Lưới chọn khung hình nhận xét AI" })).toBeTruthy();
    });

    // Switch to Hybrid QA mode and send a question -> Markdown heading & list must render
    fireEvent.click(screen.getByRole("button", { name: /Hỏi đáp & Tìm kiếm thông minh/i }));
    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, { target: { value: "So sánh C41 và ECN2" } });
    fireEvent.click(screen.getByRole("button", { name: "Gửi cho Trợ lý AI" }));

    await waitFor(() => {
      const h2 = container.querySelector("h2");
      expect(h2?.textContent).toContain("So sánh nhanh");
      expect(container.querySelector("ul li strong")?.textContent).toBe("C-41");
    });
  });
});
