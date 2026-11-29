import { describe, expect, it } from "vitest";
import {
  extractPageItems,
  unwrapApiData,
  type ApiResponse,
} from "@/shared/api/apiEnvelope";
import {
  formatConditionGradeLabel,
  formatFilmFormatLabel,
  formatProcessLabel,
  formatVnd,
  formatWalletEntryLabel,
  normalizeBankAccountName,
} from "@/shared/utils/formatters";
import { formatLocationArea } from "@/shared/utils/vnLocations";

describe("Consumer formatters, VN locations & API unwrap helpers", () => {
  it("formats VND currency cleanly and handles free items", () => {
    expect(formatVnd(185000)).toBe("185.000 ₫");
    expect(formatVnd(0, { freeLabel: "Miễn phí" })).toBe("Miễn phí");
    expect(formatVnd(null)).toBe("Liên hệ");
  });

  it("translates backend enums into natural Vietnamese consumer copy without leaking raw codes", () => {
    const filmFormat = formatFilmFormatLabel("FMT_135");
    expect(filmFormat).toBe("Phim 35mm");
    expect(filmFormat).not.toContain("FMT_");

    const process = formatProcessLabel("ECN2");
    expect(process).toBe("Điện ảnh ECN-2");
    expect(process).not.toBe("ECN2");

    const condition = formatConditionGradeLabel("NEAR_MINT");
    expect(condition).toContain("Rất đẹp");
    expect(condition).not.toContain("NEAR_MINT");

    const walletEntry = formatWalletEntryLabel("ESCROW_IN");
    expect(walletEntry).not.toContain("ESCROW_IN");
    expect(walletEntry).not.toContain("DEBIT");

    const blankRefund = formatWalletEntryLabel("BLANK_ROLL_REFUND");
    expect(blankRefund).toContain("cuộn phim trắng");
    expect(blankRefund).not.toContain("BLANK_ROLL_REFUND");
  });

  it("normalizes Vietnamese bank account holder names to ASCII uppercase", () => {
    expect(normalizeBankAccountName("Nguyễn Gia Huy")).toBe("NGUYEN GIA HUY");
    expect(normalizeBankAccountName("  trần đặng   khôi 123 ")).toBe("TRAN DANG KHOI");
  });

  it("humanizes Vietnamese province, district and ward codes without leaking numeric codes", () => {
    const area = formatLocationArea("79", "760", "26734");
    expect(area).toBe("Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh");
    expect(area).not.toMatch(/\b79\b|\b760\b|\b26734\b/);
  });

  it("unwraps both ApiResponse envelopes and raw DTO payloads safely", () => {
    const wrapped: ApiResponse<{ name: string }> = {
      success: true,
      code: "SUCCESS",
      message: "OK",
      data: { name: "Lab Sài Gòn" },
    };
    const raw = [{ id: "1", title: "Cuộn Kodak Gold 200" }];

    expect(unwrapApiData(wrapped)).toEqual({ name: "Lab Sài Gòn" });
    expect(unwrapApiData(raw)).toEqual(raw);
    expect(extractPageItems({ items: [{ id: 1 }], page: 0, size: 10, totalElements: 1, totalPages: 1 })).toEqual([{ id: 1 }]);
    expect(extractPageItems({ item: [{ id: 2 }], page: 0, size: 10, totalElements: 1, totalPages: 1 })).toEqual([{ id: 2 }]);
  });
});
