import React, { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorRetryState } from "../ErrorRetryState";
import { InteractiveStarRating } from "../InteractiveStarRating";
import { MarkdownContent } from "../MarkdownContent";
import { PaginationBar } from "../PaginationBar";
import { QrCodeBox } from "../QrCodeBox";

afterEach(() => {
  cleanup();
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
});
