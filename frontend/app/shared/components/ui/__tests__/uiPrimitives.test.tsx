import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Drawer } from "@/shared/components/ui/Drawer";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { cn } from "@/shared/utils/cn";

describe("Editorial Light UI Primitives & cn utility", () => {
  it("merges conflicting Tailwind classes cleanly via cn()", () => {
    expect(cn("px-2 py-1 bg-canvas", false && "hidden", "px-4 bg-terracotta-cta")).toBe(
      "py-1 px-4 bg-terracotta-cta"
    );
  });

  it("renders Button variants, loading state and disables clicks while loading", () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button variant="primary" onClick={onClick}>
        Đặt lịch tráng phim
      </Button>
    );

    const btn = screen.getByRole("button", { name: "Đặt lịch tráng phim" });
    expect(btn.className).toContain("bg-terracotta-cta");
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button variant="danger" isLoading onClick={onClick}>
        Đang xử lý
      </Button>
    );
    const loadingBtn = screen.getByRole("button", { name: "Đang xử lý" }) as HTMLButtonElement;
    expect(loadingBtn.disabled).toBe(true);
    expect(loadingBtn.className).toContain("bg-brick-text");
    fireEvent.click(loadingBtn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders Input with associated label, required asterisk and validation error message", () => {
    render(
      <Input
        label="Email đăng nhập"
        required
        placeholder="nhiepanh@analoghub.vn"
        error="Email không đúng định dạng"
      />
    );

    const input = screen.getByLabelText(/Email đăng nhập/i);
    expect(input).toBeTruthy();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Email không đúng định dạng")).toBeTruthy();
  });

  it("renders Badge variants for consumer labels", () => {
    render(
      <div>
        <Badge variant="amber">Phim 35mm</Badge>
        <Badge variant="sage" size="sm">
          Đang nhận phim
        </Badge>
      </div>
    );

    expect(screen.getByText("Phim 35mm").className).toContain("text-amber-text");
    expect(screen.getByText("Đang nhận phim").className).toContain("text-sage-text");
  });

  it("traps Tab / Shift+Tab focus inside Modal and closes on Escape key", () => {
    const onClose = vi.fn();

    render(
      <Modal
        isOpen
        onClose={onClose}
        title="Xác nhận đặt lịch"
        description="Kiểm tra thông tin trước khi thanh toán"
        footer={
          <>
            <button type="button">Hủy bỏ</button>
            <button type="button">Xác nhận</button>
          </>
        }
      >
        <input aria-label="Lời dặn tiệm" />
      </Modal>
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(document.body.style.overflow).toBe("hidden");

    const closeBtn = screen.getByLabelText("Đóng hộp thoại");
    const noteInput = screen.getByLabelText("Lời dặn tiệm");
    const cancelBtn = screen.getByRole("button", { name: "Hủy bỏ" });
    const confirmBtn = screen.getByRole("button", { name: "Xác nhận" });

    expect(document.activeElement).toBe(closeBtn);

    confirmBtn.focus();
    expect(document.activeElement).toBe(confirmBtn);
    fireEvent.keyDown(window, { key: "Tab", shiftKey: false });
    expect(document.activeElement).toBe(closeBtn);

    closeBtn.focus();
    fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(confirmBtn);

    expect(noteInput).toBeTruthy();
    expect(cancelBtn).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("modal-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("preserves focus inside Modal input across parent re-renders with inline onClose", () => {
    const { rerender } = render(
      <Modal isOpen onClose={() => {}} title="Ghi chú cuộn phim">
        <input aria-label="Ghi chú Push/Pull" value="" onChange={() => {}} />
      </Modal>
    );

    const input = screen.getByLabelText("Ghi chú Push/Pull");
    input.focus();
    expect(document.activeElement).toBe(input);

    rerender(
      <Modal isOpen onClose={() => {}} title="Ghi chú cuộn phim">
        <input aria-label="Ghi chú Push/Pull" value="Tăng sáng +1 stop" onChange={() => {}} />
      </Modal>
    );

    expect(document.activeElement).toBe(input);
  });

  it("renders Drawer on specified side and closes on Escape or backdrop click", () => {
    const onClose = vi.fn();

    render(
      <Drawer isOpen onClose={onClose} title="Trợ lý Nhiếp ảnh AI" side="right">
        <p>Tư vấn chọn phim và đọc ảnh scan</p>
      </Drawer>
    );

    expect(screen.getByText("Trợ lý Nhiếp ảnh AI")).toBeTruthy();
    expect(screen.getByText("Tư vấn chọn phim và đọc ảnh scan")).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId("drawer-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
