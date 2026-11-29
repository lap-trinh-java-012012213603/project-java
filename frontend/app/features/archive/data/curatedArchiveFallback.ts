import type {
  ArchiveAlbum,
  ArchiveFrame,
  ArchiveRoll,
  ConsumerAiFeedback,
} from "../types";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysFromNowIso(days: number): string {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

export function formatFrameNumber(frameNumber: number): string {
  const safe = Number.isFinite(frameNumber) && frameNumber > 0 ? Math.floor(frameNumber) : 1;
  return `#${String(safe).padStart(2, "0")}`;
}

export const CURATED_ARCHIVE_ALBUMS: ArchiveAlbum[] = [
  {
    id: "demo-album-dalat",
    title: "Đà Lạt sương sớm",
    description: "Những buổi sáng đi bộ quanh hồ Xuân Hương và đồi thông Trại Mát.",
    visibility: "PRIVATE",
    createdAt: daysAgoIso(12),
    isDemo: true,
  },
  {
    id: "demo-album-saigon",
    title: "Lang thang Sài Gòn",
    description: "Ánh nắng cuối chiều trên những con hẻm cũ Quận 1 và Quận 3.",
    visibility: "PUBLIC",
    createdAt: daysAgoIso(20),
    isDemo: true,
  },
  {
    id: "demo-album-portrait",
    title: "Chân dung ngày nắng",
    description: "Bộ ảnh kỷ niệm bạn bè với Kodak Portra 400 và ống 50mm f/1.4.",
    visibility: "PRIVATE",
    createdAt: daysAgoIso(5),
    isDemo: true,
  },
];

const DALAT_FRAMES: ArchiveFrame[] = [
  {
    id: "demo-frame-dalat-1",
    frameNumber: 1,
    webUrl:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 6_400_000,
    qcStatus: "EXCELLENT",
    isFavorite: true,
    exifMetadata: {
      aperture: "f/5.6",
      shutterSpeed: "1/250s",
      locationNote: "Đồi thông Trại Mát, Đà Lạt",
      personalNote: "Ánh nắng xuyên qua lớp sương mỏng lúc 6h15 sáng.",
    },
  },
  {
    id: "demo-frame-dalat-2",
    frameNumber: 2,
    webUrl:
      "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 5_900_000,
    qcStatus: "PASSED",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/8",
      shutterSpeed: "1/125s",
      locationNote: "Hồ Tuyền Lâm",
    },
  },
  {
    id: "demo-frame-dalat-3",
    frameNumber: 3,
    webUrl:
      "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 6_150_000,
    qcStatus: "PASSED",
    isFavorite: true,
    exifMetadata: {
      aperture: "f/4",
      shutterSpeed: "1/60s",
      locationNote: "Rừng thông đường Mimosa",
    },
  },
  {
    id: "demo-frame-dalat-4",
    frameNumber: 4,
    webUrl:
      "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 6_800_000,
    qcStatus: "EXCELLENT",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/8",
      shutterSpeed: "1/500s",
      locationNote: "Đỉnh Langbiang",
    },
  },
  {
    id: "demo-frame-dalat-5",
    frameNumber: 5,
    webUrl:
      "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 5_750_000,
    qcStatus: "NEEDS_ATTENTION",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/2.8",
      shutterSpeed: "1/30s",
      locationNote: "Bến thuyền chiều muộn",
      personalNote: "Bù +1 stop nhưng trời tắt nắng nhanh.",
    },
  },
  {
    id: "demo-frame-dalat-6",
    frameNumber: 6,
    webUrl:
      "https://images.unsplash.com/photo-1472214103451-9374bd1c798e?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1472214103451-9374bd1c798e?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 6_250_000,
    qcStatus: "PASSED",
    isFavorite: true,
    exifMetadata: {
      aperture: "f/5.6",
      shutterSpeed: "1/250s",
      locationNote: "Thung lũng Cầu Đất",
    },
  },
  {
    id: "demo-frame-dalat-7",
    frameNumber: 7,
    webUrl:
      "https://images.unsplash.com/photo-1433086966358-54859d0ed716?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1433086966358-54859d0ed716?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 6_100_000,
    qcStatus: "PASSED",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/4",
      shutterSpeed: "1/125s",
      locationNote: "Suối Datanla",
    },
  },
  {
    id: "demo-frame-dalat-8",
    frameNumber: 8,
    webUrl:
      "https://images.unsplash.com/photo-1493246507139-91e8fad9978e?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1493246507139-91e8fad9978e?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 6_540_000,
    qcStatus: "EXCELLENT",
    isFavorite: true,
    exifMetadata: {
      aperture: "f/5.6",
      shutterSpeed: "1/250s",
      locationNote: "Đồi chè buổi sớm",
    },
  },
];

const SAIGON_FRAMES: ArchiveFrame[] = [
  {
    id: "demo-frame-sg-1",
    frameNumber: 1,
    webUrl:
      "https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 5_800_000,
    qcStatus: "PASSED",
    isFavorite: true,
    exifMetadata: {
      aperture: "f/2.8",
      shutterSpeed: "1/125s",
      locationNote: "Phố đi bộ Nguyễn Huệ",
    },
  },
  {
    id: "demo-frame-sg-2",
    frameNumber: 2,
    webUrl:
      "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 6_020_000,
    qcStatus: "EXCELLENT",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/2",
      shutterSpeed: "1/60s",
      locationNote: "Chợ Bến Thành lúc lên đèn",
    },
  },
  {
    id: "demo-frame-sg-3",
    frameNumber: 3,
    webUrl:
      "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 5_400_000,
    qcStatus: "PASSED",
    isFavorite: true,
    exifMetadata: {
      aperture: "f/2.8",
      shutterSpeed: "1/250s",
      locationNote: "Quán cà phê vợt hẻm Phan Đình Phùng",
    },
  },
  {
    id: "demo-frame-sg-4",
    frameNumber: 4,
    webUrl:
      "https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=1400&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=640&q=80",
    widthPx: 3600,
    heightPx: 2400,
    sizeBytes: 5_650_000,
    qcStatus: "NEEDS_ATTENTION",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/1.8",
      shutterSpeed: "1/30s",
      locationNote: "Đèn neon hẻm Bùi Viện",
    },
  },
];

const PORTRAIT_FRAMES: ArchiveFrame[] = [
  {
    id: "demo-frame-pt-1",
    frameNumber: 1,
    webUrl:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1200&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80",
    widthPx: 3200,
    heightPx: 3200,
    sizeBytes: 7_100_000,
    qcStatus: "EXCELLENT",
    isFavorite: true,
    exifMetadata: {
      aperture: "f/2",
      shutterSpeed: "1/500s",
      locationNote: "Công viên Tao Đàn, nắng chiều 16h",
    },
  },
  {
    id: "demo-frame-pt-2",
    frameNumber: 2,
    webUrl:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1200&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=600&q=80",
    widthPx: 3200,
    heightPx: 3200,
    sizeBytes: 6_850_000,
    qcStatus: "PASSED",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/2.8",
      shutterSpeed: "1/250s",
      locationNote: "Cầu Ánh Sao",
    },
  },
  {
    id: "demo-frame-pt-3",
    frameNumber: 3,
    webUrl:
      "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1200&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=600&q=80",
    widthPx: 3200,
    heightPx: 3200,
    sizeBytes: 6_920_000,
    qcStatus: "EXCELLENT",
    isFavorite: true,
    exifMetadata: {
      aperture: "f/2.8",
      shutterSpeed: "1/500s",
      locationNote: "Sân thượng Thảo Điền",
    },
  },
  {
    id: "demo-frame-pt-4",
    frameNumber: 4,
    webUrl:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=1200&q=85",
    thumbUrl:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80",
    widthPx: 3200,
    heightPx: 3200,
    sizeBytes: 6_600_000,
    qcStatus: "PASSED",
    isFavorite: false,
    exifMetadata: {
      aperture: "f/4",
      shutterSpeed: "1/125s",
      locationNote: "Tiệm sách cũ đường Trần Nhân Tôn",
    },
  },
];

export const CURATED_ARCHIVE_ROLLS: ArchiveRoll[] = [
  {
    id: "demo-roll-dalat-gold200",
    albumId: "demo-album-dalat",
    rollTitle: "Kodak Gold 200 — Bình minh Đà Lạt",
    cameraModel: "Nikon FM2n",
    lensModel: "Nikkor 50mm f/1.4 AI-S",
    shotIso: 200,
    shotDate: daysAgoIso(12).slice(0, 10),
    processType: "C41",
    scanScannerModel: "NORITSU_HS1800",
    contactSheetUrl:
      "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1400&q=80",
    frameCount: DALAT_FRAMES.length,
    totalSizeBytes: DALAT_FRAMES.reduce((acc, f) => acc + (f.sizeBytes || 0), 0),
    rawExpiresAt: daysFromNowIso(18),
    createdAt: daysAgoIso(10),
    frames: DALAT_FRAMES,
    isDemo: true,
  },
  {
    id: "demo-roll-saigon-cinestill",
    albumId: "demo-album-saigon",
    rollTitle: "CineStill 800T — Sài Gòn lên đèn",
    cameraModel: "Leica M6 TTL",
    lensModel: "Summicron 35mm f/2 ASPH",
    shotIso: 800,
    shotDate: daysAgoIso(20).slice(0, 10),
    processType: "ECN2",
    scanScannerModel: "FRONTIER_SP3000",
    contactSheetUrl:
      "https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=1400&q=80",
    frameCount: SAIGON_FRAMES.length,
    totalSizeBytes: SAIGON_FRAMES.reduce((acc, f) => acc + (f.sizeBytes || 0), 0),
    rawExpiresAt: daysFromNowIso(4),
    createdAt: daysAgoIso(18),
    frames: SAIGON_FRAMES,
    isDemo: true,
  },
  {
    id: "demo-roll-portrait-portra",
    albumId: "demo-album-portrait",
    rollTitle: "Kodak Portra 400 — Chân dung nắng chiều",
    cameraModel: "Hasselblad 500C/M",
    lensModel: "Carl Zeiss Planar 80mm f/2.8",
    shotIso: 400,
    shotDate: daysAgoIso(5).slice(0, 10),
    processType: "C41",
    scanScannerModel: "FRONTIER_SP3000",
    contactSheetUrl:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1400&q=80",
    frameCount: PORTRAIT_FRAMES.length,
    totalSizeBytes: PORTRAIT_FRAMES.reduce((acc, f) => acc + (f.sizeBytes || 0), 0),
    rawExpiresAt: daysFromNowIso(25),
    createdAt: daysAgoIso(4),
    frames: PORTRAIT_FRAMES,
    isDemo: true,
  },
];

export function buildDemoAiFeedback(
  frame: ArchiveFrame,
  symptomNote?: string
): ConsumerAiFeedback {
  const isNeedsAttention =
    frame.qcStatus?.toUpperCase() === "NEEDS_ATTENTION" ||
    frame.qcStatus?.toUpperCase() === "FLAGGED";

  const trimmedNote = symptomNote?.trim();

  if (isNeedsAttention) {
    return {
      summaryLabel: "Có gợi ý tinh chỉnh ánh sáng nhẹ",
      sharpnessSummaryVi: "Chủ thể giữ nét vừa đủ ở vùng trung tâm, rìa ảnh hơi mềm tự nhiên theo khẩu mở lớn.",
      exposureSummaryVi: "Vùng tối hơi thiếu sáng nhẹ nên hạt phim hiện rõ hơn ở các góc.",
      colorSummaryVi: "Tông màu có hơi nghiêng ấm nhẹ dưới nguồn sáng yếu.",
      surfaceSummaryVi: "Bề mặt phim sạch sẽ, không phát hiện vết trầy dài hay hạt bụi lớn.",
      visionCritiqueVi: trimmedNote
        ? `Khung ${formatFrameNumber(frame.frameNumber)} có độ chuyển sáng tự nhiên nhưng vùng tối hơi chìm so với ánh sáng ghi nhận ("${trimmedNote}"). Độ chi tiết vẫn giữ lại tốt khi xem ở kích thước đầy đủ.`
        : `Khung ${formatFrameNumber(frame.frameNumber)} giữ được không khí trầm ấm của buổi chụp thiếu sáng, vùng shadow hơi sẫm nhẹ nhưng tổng thể vẫn hài hòa.`,
      recommendedActionVi:
        "Với bối cảnh thiếu sáng tương tự ở cuộn tiếp theo, bạn có thể bù thêm nửa đến một stop sáng hoặc ưu tiên đo sáng vào vùng tối để ảnh trong trẻo hơn.",
      originHintVi: "Gợi ý xuất phát từ điều kiện ánh sáng và thiết lập đo sáng khi bấm máy.",
      analyzedAtLabel: "Vừa phân tích",
    };
  }

  return {
    summaryLabel: "Độ nét & màu sắc cân bằng tốt",
    sharpnessSummaryVi: "Độ nét rõ ràng ở điểm lấy nét chính, chi tiết kết cấu được máy quét giữ lại đầy đủ.",
    exposureSummaryVi: "Phơi sáng cân bằng giữa vùng sáng và vùng tối, không bị cháy chi tiết bầu trời.",
    colorSummaryVi: "Tông màu trung thực, chuyển sắc mềm mại đúng chất phim.",
    surfaceSummaryVi: "Bề mặt phim sạch đẹp, không ghi nhận bụi hay vết xước đáng chú ý.",
    visionCritiqueVi: trimmedNote
      ? `Dựa trên ghi chú của bạn ("${trimmedNote}"), khung ${formatFrameNumber(frame.frameNumber)} vẫn cho dải sáng ổn định và sắc độ tự nhiên, rất phù hợp để in ảnh hoặc lưu giữ làm ảnh chính.`
      : `Khung ${formatFrameNumber(frame.frameNumber)} có bố cục gọn gàng, chuyển vùng sáng tối êm dịu và dải màu trong trẻo đặc trưng của phim.`,
    recommendedActionVi:
      "Khung hình đã sẵn sàng để tải bản gốc hoặc gắn tim vào bộ sưu tập nổi bật của bạn.",
    analyzedAtLabel: "Vừa phân tích",
  };
}
