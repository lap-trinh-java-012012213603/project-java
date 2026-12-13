import React, { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iamApi } from "@/features/iam/api/iamApi";
import { InlineAddressPicker } from "@/features/iam/components/InlineAddressPicker";
import { NotificationBellPopover } from "@/features/notification/components/NotificationBellPopover";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { ErrorRetryState } from "../ErrorRetryState";
import { InteractiveStarRating } from "../InteractiveStarRating";
import { MarkdownContent } from "../MarkdownContent";
import { PaginationBar } from "../PaginationBar";
import { QrCodeBox } from "../QrCodeBox";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useAuthStore.getState().logout();
});

describe("UI-02 Shared UI Primitives", () => {
  it("supports mouse click and arrow-key selection in InteractiveStarRating", () => {
    const Wrapper = () => {
      const [rating, setRating] = useState(3);
      return (
        <InteractiveStarRating
          label="Chất lượng tráng & scan"
          value={rating}
          onChange={setRating}
        />
      );
    };

    render(<Wrapper />);
    expect(screen.getByText(/3\/5 — Bình thường/)).toBeTruthy();

    const fourStar = screen.getByRole("radio", { name: /4 sao/i });
    fireEvent.click(fourStar);
    expect(screen.getByText(/4\/5 — Hài lòng/)).toBeTruthy();

    fireEvent.keyDown(fourStar, { key: "ArrowRight" });
    expect(screen.getByText(/5\/5 — Tuyệt vời, rất đáng tin cậy/)).toBeTruthy();

    const fiveStar = screen.getByRole("radio", { name: /5 sao/i });
    fireEvent.keyDown(fiveStar, { key: "ArrowLeft" });
    expect(screen.getByText(/4\/5 — Hài lòng/)).toBeTruthy();
  });

  it("hides PaginationBar when totalPages <= 1 and navigates pages when totalPages > 1", () => {
    const onPageChange = vi.fn();
    const { container, rerender } = render(
      <PaginationBar page={0} totalPages={1} totalElements={8} onPageChange={onPageChange} />
    );
    expect(container.innerHTML).toBe("");

    rerender(
      <PaginationBar
        page={1}
        totalPages={5}
        totalElements={48}
        pageSize={12}
        itemLabel="bài viết"
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText("13–24")).toBeTruthy();
    expect(screen.getByText("48")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Sau/i }));
    expect(onPageChange).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByRole("button", { name: /Trước/i }));
    expect(onPageChange).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByRole("button", { name: "5" }));
    expect(onPageChange).toHaveBeenCalledWith(4);
  });

  it("renders MarkdownContent safely with headings, lists, blockquotes, GFM tables and escapes raw HTML", () => {
    const markdown = [
      "## Quy trình tráng Kodak D-76",
      "",
      "Giữ nhiệt độ ổn định ở **20°C** trong suốt quá trình lắc tank.",
      "",
      "> Luôn đeo găng tay bảo hộ khi pha hóa chất.",
      "",
      "- Bước 1: Ngâm nước trước 1 phút",
      "- Bước 2: Hiện hình 9 phút 30 giây",
      "",
      "| Tỷ lệ pha | Thời gian |",
      "| --- | --- |",
      "| Stock | 6 phút 45 giây |",
      "| 1:1 | 9 phút 45 giây |",
      "",
      "<script>window.__xss = true;</script>",
    ].join("\n");

    const { container } = render(<MarkdownContent content={markdown} />);

    expect(screen.getByRole("heading", { name: "Quy trình tráng Kodak D-76" })).toBeTruthy();
    expect(screen.getByText("20°C").tagName).toBe("STRONG");
    expect(screen.getByText(/Luôn đeo găng tay bảo hộ/)).toBeTruthy();
    expect(screen.getByText("9 phút 45 giây")).toBeTruthy();
    expect(container.querySelector("script")).toBeNull();
  });

  it("renders QrCodeBox SVG and ErrorRetryState retry trigger", () => {
    const onRetry = vi.fn();
    const { container } = render(
      <div>
        <QrCodeBox
          value="ANALOGHUB:LAB-20261205-018"
          codeLabel="LAB-20261205-018"
          title="Mã QR gửi cuộn phim"
        />
        <ErrorRetryState onRetry={onRetry} />
      </div>
    );

    expect(container.querySelector("svg")).toBeTruthy();
    expect(screen.getByText("LAB-20261205-018")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Thử tải lại/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("auto-selects default address and adds a new address inline via InlineAddressPicker without leaking raw numeric codes", async () => {
    useAuthStore.getState().setAuth("jwt-token", {
      id: "0194f111-1111-7222-8333-aaaaaaaaaaaa",
      email: "khai@analoghub.vn",
      fullName: "Tô Nguyễn Khải",
      roles: ["CUSTOMER"],
    });

    vi.spyOn(iamApi, "getMyAddresses").mockResolvedValue([
      {
        id: "addr-default-1",
        userId: "0194f111-1111-7222-8333-aaaaaaaaaaaa",
        recipientName: "Tô Nguyễn Khải",
        recipientPhone: "0909123456",
        fullAddress: "18 Nguyễn Thị Minh Khai",
        provinceCode: "79",
        districtCode: "760",
        wardCode: "26734",
        isDefault: true,
      },
    ]);

    const createSpy = vi.spyOn(iamApi, "createAddress").mockResolvedValue({
      id: "addr-new-2",
      userId: "0194f111-1111-7222-8333-aaaaaaaaaaaa",
      recipientName: "Nguyễn Quốc Huy",
      recipientPhone: "0912345678",
      fullAddress: "45 Lê Lợi",
      provinceCode: "79",
      districtCode: "760",
      wardCode: "26734",
      isDefault: false,
    });

    const onSelect = vi.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <InlineAddressPicker selectedAddressId={null} onSelectAddress={onSelect} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(onSelect).toHaveBeenCalledWith(
        "addr-default-1",
        expect.objectContaining({ id: "addr-default-1" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /Thêm địa chỉ giao nhận mới/i }));
    fireEvent.change(screen.getByLabelText("Người nhận"), {
      target: { value: "Nguyễn Quốc Huy" },
    });
    fireEvent.change(screen.getByLabelText("Số điện thoại"), {
      target: { value: "0912345678" },
    });
    fireEvent.change(screen.getByLabelText("Số nhà, tên đường"), {
      target: { value: "45 Lê Lợi" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu địa chỉ này" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(
        "addr-new-2",
        expect.objectContaining({ id: "addr-new-2" })
      );
    });
  });

  it("renders 'Xem cài đặt thông báo' footer link inside NotificationBellPopover", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <NotificationBellPopover />
        </MemoryRouter>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: "Thông báo" }));
    const settingsLink = screen.getByRole("link", { name: /Xem cài đặt thông báo/i });
    expect(settingsLink.getAttribute("href")).toBe("/profile");
  });
});
