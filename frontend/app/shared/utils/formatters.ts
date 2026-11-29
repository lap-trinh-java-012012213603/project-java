export function formatVnd(
  amount?: number | string | null,
  options?: { freeLabel?: string }
): string {
  if (amount === null || amount === undefined || amount === "") {
    return "Liên hệ";
  }
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(num)) return "Liên hệ";
  if (num === 0 && options?.freeLabel) {
    return options.freeLabel;
  }
  return `${Math.round(num).toLocaleString("vi-VN")} ₫`;
}

export function formatDateVi(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatMonthYearVi(iso?: string | null): string {
  if (!iso) return "Thành viên mới";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Thành viên mới";
  return `Thành viên từ thg ${date.getMonth() + 1}, ${date.getFullYear()}`;
}

export function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatRelativeTimeVi(iso?: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Vừa xong";
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 30) return `${diffDay} ngày trước`;
  return formatDateVi(iso);
}

export function formatDaysRemainingVi(iso?: string | null): string {
  if (!iso) return "";
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return "";
  const diffDays = Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Sắp hết hạn lưu bản gốc";
  return `Lưu bản gốc thêm ${diffDays} ngày`;
}

export function formatCountdown72h(deadlineIso?: string | null): string {
  if (!deadlineIso) return "Đang trong 72h kiểm tra máy";
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  if (Number.isNaN(diffMs) || diffMs <= 0) {
    return "Đã hết hạn 72h kiểm tra";
  }
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `Còn ${hours} giờ ${minutes} phút kiểm tra máy`;
}

export function formatFileSizeVi(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

const FILM_FORMAT_LABELS: Record<string, string> = {
  FMT_135: "Phim 35mm",
  "135": "Phim 35mm",
  "35MM": "Phim 35mm",
  FMT_120: "Khổ trung 120",
  "120": "Khổ trung 120",
  FMT_SHEET: "Phim tấm khổ lớn",
  FMT_110: "Phim bỏ túi 110",
  HALF_FRAME: "Nửa khung 35mm",
};

export function formatFilmFormatLabel(code?: string | null): string {
  if (!code) return "Phim cuộn";
  return FILM_FORMAT_LABELS[code.toUpperCase()] || "Phim cuộn";
}

const PROCESS_LABELS: Record<string, string> = {
  C41: "Phim màu C-41",
  ECN2: "Điện ảnh ECN-2",
  BW: "Đen trắng thủ công",
  B_W: "Đen trắng thủ công",
  E6: "Phim dương bản E-6",
};

export function formatProcessLabel(code?: string | null): string {
  if (!code) return "Tráng tiêu chuẩn";
  return PROCESS_LABELS[code.toUpperCase()] || "Tráng tiêu chuẩn";
}

const SCAN_RESOLUTION_LABELS: Record<string, string> = {
  NONE: "Chỉ tráng (Không scan)",
  STD_2000: "Tiêu chuẩn (JPEG 2000px)",
  HIGH_4000: "Độ nét cao (JPEG 4000px)",
  ULTRA_TIFF_6000: "Chuyên nghiệp (TIFF 6000px)",
  STD_JPEG: "Tiêu chuẩn (JPEG)",
  STANDARD: "Tiêu chuẩn (JPEG)",
  HIGH_JPEG: "Độ nét cao (JPEG lớn)",
  HIGH: "Độ nét cao (JPEG lớn)",
  TIFF_16BIT: "Chuyên nghiệp (TIFF 16-bit)",
  HIGH_TIFF: "Chuyên nghiệp (TIFF 16-bit)",
  SUPER_RES: "Siêu nét khổ lớn",
};

export function formatScanResolutionLabel(code?: string | null): string {
  if (!code) return "Tiêu chuẩn (JPEG)";
  return SCAN_RESOLUTION_LABELS[code.toUpperCase()] || "Quét ảnh số chất lượng cao";
}

const CONDITION_GRADE_LABELS: Record<string, string> = {
  MINT: "Sưu tầm như mới (99%)",
  NEAR_MINT: "Rất đẹp (97–98%)",
  EXCELLENT: "Ngoại hình đẹp (93–95%)",
  VERY_GOOD: "Hoạt động hoàn hảo (90%)",
  USER_GOOD: "Hoạt động tốt, trầy nhẹ",
  GOOD: "Hoạt động ổn định",
  FAIR: "Cần bảo dưỡng thêm",
  FOR_PARTS: "Lấy linh kiện / Trưng bày",
};

export function formatConditionGradeLabel(code?: string | null): string {
  if (!code) return "Đã kiểm tra cơ tốc";
  return CONDITION_GRADE_LABELS[code.toUpperCase()] || "Đã kiểm tra cơ tốc";
}

const CATEGORY_LABELS: Record<string, string> = {
  SLR: "Máy SLR cơ học",
  RANGEFINDER: "Máy ngắm thẳng (Rangefinder)",
  POINT_AND_SHOOT: "Máy du lịch tự động",
  MEDIUM_FORMAT: "Máy khổ trung 120",
  TLR: "Máy hai mắt (TLR)",
  CAMERA_BODY: "Thân máy phim",
  LENS: "Ống kính rời",
  FILM_ROLL: "Cuộn phim lẻ",
  FILM_STOCK: "Cuộn phim lẻ",
  FLASH_ACCESSORY: "Đèn Flash & Phụ kiện",
  DARKROOM_GEAR: "Thiết bị buồng tối",
  ACCESSORY: "Phụ kiện & Đo sáng",
};

export function formatCategoryLabel(code?: string | null): string {
  if (!code) return "Thiết bị phim";
  return CATEGORY_LABELS[code.toUpperCase()] || "Thiết bị phim";
}

const FULFILLMENT_IN_LABELS: Record<string, string> = {
  SELF_DROP_OFF: "Tự mang phim tới tiệm",
  PICKUP_DELIVERY: "Tài xế đến lấy tận nơi",
};

export function formatFulfillmentInLabel(code?: string | null): string {
  if (!code) return "Tự mang phim tới tiệm";
  return FULFILLMENT_IN_LABELS[code.toUpperCase()] || "Gửi phim cho tiệm";
}

const FULFILLMENT_OUT_LABELS: Record<string, string> = {
  DIGITAL_ONLY: "Chỉ nhận file ảnh online",
  SELF_PICKUP_NEGATIVE: "Tự ghé tiệm lấy phim gốc",
  RETURN_DELIVERY_NEGATIVE: "Giao trả phim gốc tận nhà",
};

export function formatFulfillmentOutLabel(code?: string | null): string {
  if (!code) return "Chỉ nhận file ảnh online";
  return FULFILLMENT_OUT_LABELS[code.toUpperCase()] || "Nhận ảnh & phim gốc";
}

const LAB_ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  PAID_WAITING_FILM: "Đã thanh toán — Chờ gửi phim",
  IN_DELIVERY_TO_LAB: "Đang giao phim đến tiệm",
  IN_LAB_PROCESSING: "Đang tráng & quét tại buồng tối",
  SCAN_DELIVERED: "Đã trả ảnh số — Chờ nhận phim gốc",
  RETURNING_NEGATIVE: "Đang giao trả phim gốc",
  CONFIRMED: "Đã xác nhận, chờ gửi phim",
  AWAITING_DROP_OFF: "Chờ gửi phim tới tiệm",
  IN_TRANSIT_TO_LAB: "Đang giao phim đến tiệm",
  RECEIVED_AT_LAB: "Tiệm đã nhận cuộn phim",
  CHECKED_IN: "Đã tiếp nhận vào buồng tối",
  DEVELOPING: "Đang tráng hóa chất",
  SCANNING: "Đang quét ảnh số",
  UPLOADED: "Đang hoàn thiện ảnh",
  COMPLETED: "Đã trả ảnh vào Kho số",
  CANCELLED: "Đã hủy đơn",
  DISPUTED: "Đang hỗ trợ giải quyết khiếu nại",
  REFUNDED: "Đã hoàn tiền",
};

export function formatLabOrderStatusLabel(status?: string | null): string {
  if (!status) return "Đang xử lý";
  return LAB_ORDER_STATUS_LABELS[status.toUpperCase()] || "Đang xử lý";
}

const MARKET_ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: "Chờ thanh toán",
  ESCROW_HELD: "Đã thanh toán — Tiền được giữ bảo vệ",
  ESCROW_HELD_AWAITING_SHIP: "Đã thanh toán — Chờ người bán đóng gói gửi máy",
  PAID: "Đã thanh toán — Chờ người bán gửi máy",
  AWAITING_SHIPMENT: "Người bán đang đóng gói",
  SHIPPED: "Đang giao đến bạn",
  IN_TRANSIT: "Đang giao đến bạn",
  DELIVERED_INSPECTING: "Đang trong 72h kiểm tra máy",
  DELIVERED: "Đang trong 72h kiểm tra máy",
  COMPLETED: "Giao dịch hoàn tất",
  DISPUTED: "Đang hỗ trợ giải quyết khiếu nại",
  CANCELLED: "Đã hủy đơn",
  REFUNDED: "Đã hoàn tiền cho người mua",
};

export function formatMarketOrderStatusLabel(status?: string | null): string {
  if (!status) return "Đang xử lý";
  return MARKET_ORDER_STATUS_LABELS[status.toUpperCase()] || "Đang xử lý";
}

const WALLET_ENTRY_LABELS: Record<string, string> = {
  ESCROW_IN: "Tiền bảo vệ giao dịch tạm giữ",
  ESCROW_RELEASE: "Tiền bán thiết bị đã về ví",
  PLATFORM_FEE: "Phí dịch vụ nền tảng AnalogHub",
  BLANK_ROLL_REFUND: "Hoàn 100% phí quét cuộn phim trắng",
  FULL_REFUND: "Hoàn tiền đơn hàng",
  PAYOUT_LOCK: "Yêu cầu rút tiền về ngân hàng",
  PAYOUT_SETTLE: "Chuyển khoản về ngân hàng thành công",
};

export function formatWalletEntryLabel(entryType?: string | null): string {
  if (!entryType) return "Giao dịch ví AnalogHub";
  return WALLET_ENTRY_LABELS[entryType.toUpperCase()] || "Giao dịch ví AnalogHub";
}

const COLOR_TONE_LABELS: Record<string, string> = {
  WARM_PASTEL: "Ấm áp, dịu mắt (Portra)",
  VINTAGE_GREEN: "Hoài cổ ngả xanh (Fuji)",
  VIVID_SATURATED: "Rực rỡ nịnh mắt (Ektar / Velvia)",
  CINEMATIC_TUNGSTEN: "Ánh đèn điện ảnh (Cinestill)",
  HIGH_CONTRAST_BW: "Đen trắng tương phản mạnh",
  FINE_GRAIN_BW: "Đen trắng hạt mịn",
};

export function formatColorToneLabel(tone?: string | null): string {
  if (!tone) return "Tự nhiên";
  return COLOR_TONE_LABELS[tone.toUpperCase()] || "Tự nhiên";
}

const LIGHTING_LABELS: Record<string, string> = {
  BRIGHT_SUNLIGHT: "Nắng đẹp ban ngày",
  OVERCAST_SHADE: "Trời râm hoặc bóng râm",
  GOLDEN_HOUR: "Hoàng hôn / Nắng chiều",
  INDOOR_WARM: "Trong nhà ánh đèn vàng",
  NIGHT_NEON: "Đêm phố đèn neon",
  MIXED_LIGHTING: "Ánh sáng hỗn hợp",
};

export function formatLightingLabel(code?: string | null): string {
  if (!code) return "Đa dạng ánh sáng";
  return LIGHTING_LABELS[code.toUpperCase()] || "Đa dạng ánh sáng";
}

const ARTICLE_CATEGORY_LABELS: Record<string, string> = {
  BEGINNER_GUIDE: "Nhập môn chụp phim",
  DARKROOM_TECHNIQUE: "Buồng tối & Hóa chất",
  FILM_REVIEW: "Đánh giá dòng phim",
  CAMERA_REPAIR: "Bảo dưỡng & Cơ tốc máy",
  FILM_CHEMISTRY: "Buồng tối & Hóa chất",
  SCANNING_TECHNIQUES: "Kỹ thuật quét & Màu sắc",
  SHOOTING_GUIDE: "Kinh nghiệm chụp phim",
  DARKROOM_SAFETY: "An toàn pha chế hóa chất",
};

export function formatArticleCategoryLabel(code?: string | null): string {
  if (!code) return "Cẩm nang nhiếp ảnh";
  return ARTICLE_CATEGORY_LABELS[code.toUpperCase()] || "Cẩm nang nhiếp ảnh";
}

const ARCHIVE_QC_LABELS: Record<string, string> = {
  PENDING_AI: "Đã lưu trữ an toàn",
  GOOD: "Độ nét & màu sắc rất tốt",
  UNDEREXPOSED: "Hơi thiếu sáng nhẹ vùng tối",
  OVEREXPOSED: "Vùng sáng hơi gắt nhẹ",
  BLURRY: "Khung hình mềm nét nhẹ",
  LIGHT_LEAK: "Có vệt lộ sáng hoài cổ",
  DUST_SCRATCH: "Có hạt bụi nhỏ trên mặt phim",
  PASSED: "Độ nét & màu sắc ổn định",
  EXCELLENT: "Khung hình chất lượng cao",
  NEEDS_ATTENTION: "Có gợi ý chỉnh sáng nhẹ",
  FLAGGED: "Nên kiểm tra lại ánh sáng",
  BLANK: "Khung phim trắng không có hình",
};

export function formatArchiveQcLabel(status?: string | null): string {
  if (!status) return "Đã lưu trữ an toàn";
  return ARCHIVE_QC_LABELS[status.toUpperCase()] || "Đã lưu trữ an toàn";
}

const SCANNER_LABELS: Record<string, string> = {
  NORITSU_HS1800: "Noritsu HS-1800",
  NORITSU_LS600: "Noritsu LS-600",
  FRONTIER_SP3000: "Fuji Frontier SP-3000",
  FRONTIER_SP500: "Fuji Frontier SP-500",
  HASSELBLAD_FLEXTIGHT: "Hasselblad Flextight X5",
  DSLR_SCAN: "Số hóa chuẩn màu Full-Frame",
};

export function formatScannerLabel(code?: string | null): string {
  if (!code) return "Máy quét chuyên dụng";
  const normalized = code.trim().toUpperCase();
  if (SCANNER_LABELS[normalized]) {
    return SCANNER_LABELS[normalized];
  }
  return code
    .trim()
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

const NEGATIVE_POLICY_LABELS: Record<string, string> = {
  HOLD_30_DAYS: "Tiệm giữ hộ phim gốc miễn phí 30 ngày",
  KEEP_AT_LAB_30_DAYS: "Tiệm giữ hộ phim gốc miễn phí 30 ngày",
  RETURN_IMMEDIATELY: "Gửi trả phim gốc ngay sau khi quét",
  DISPOSE_AFTER_SCAN: "Không cần giữ lại phim gốc",
};

export function formatNegativePolicyLabel(code?: string | null): string {
  if (!code) return "Tiệm giữ hộ phim gốc miễn phí 30 ngày";
  return NEGATIVE_POLICY_LABELS[code.toUpperCase()] || "Tiệm giữ hộ phim gốc miễn phí 30 ngày";
}

export function normalizeBankAccountName(rawName: string): string {
  return rawName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
