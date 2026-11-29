import type { ListingDetail, ListingSummary } from "../types";

export function normalizeDiacriticsVi(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

const OFFER_TYPE_LABELS: Record<string, string> = {
  PRICE: "Đề nghị trả giá",
  SWAP: "Đề nghị giao lưu đổi máy",
  SWAP_WITH_CASH: "Đổi máy kèm bù tiền",
};

export function formatOfferTypeLabel(code?: string | null): string {
  if (!code) return "Đề nghị thương lượng";
  return OFFER_TYPE_LABELS[code.toUpperCase()] || "Đề nghị thương lượng";
}

const OFFER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Đang chờ phản hồi",
  COUNTERED: "Người bán đề xuất mức mới",
  ACCEPTED: "Đã đồng ý giao dịch",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã rút đề nghị",
  EXPIRED: "Đã hết hạn",
};

export function formatOfferStatusLabel(status?: string | null): string {
  if (!status) return "Đang thương lượng";
  return OFFER_STATUS_LABELS[status.toUpperCase()] || "Đang thương lượng";
}

const DELIVERY_PROVIDER_LABELS: Record<string, string> = {
  AHAMOVE: "Giao nhanh nội thành (Ahamove)",
  LALAMOVE: "Giao tiêu chuẩn có bảo hiểm (Lalamove)",
  INTERNAL_DRIVER: "Đội vận chuyển AnalogHub",
};

export function formatDeliveryProviderLabel(code?: string | null): string {
  if (!code) return "Giao hàng bảo vệ 72 giờ";
  return DELIVERY_PROVIDER_LABELS[code.toUpperCase()] || "Giao hàng bảo vệ 72 giờ";
}

export const CURATED_MARKETPLACE_LISTINGS: ListingDetail[] = [
  {
    id: "demo-listing-nikon-fm2n",
    slug: "nikon-fm2n-chrome-50mm-ais",
    title: "Nikon FM2n Chrome kèm ống kính Nikkor 50mm f/1.4 AI-S",
    description:
      "Thân máy cơ khí hoàn toàn Nikon FM2n bản màng trập tổ ong, ngoại hình rất đẹp, ít trầy xước góc cạnh. Cơ tốc chuẩn xác từ 1s tới 1/4000s, đo sáng LED hoạt động nhạy chuẩn theo máy số. Kính 50mm f/1.4 AI-S trong trẻo, vòng nét mượt, không mốc rễ tre. Tặng kèm dây đeo da bò và filter UV.",
    category: "SLR",
    brand: "Nikon",
    modelName: "FM2n + 50mm f/1.4 AI-S",
    conditionGrade: "NEAR_MINT",
    technicalSpecs: {
      shutterSpeedAccuracy: "Chuẩn toàn dải 1s – 1/4000s, tốc chậm không kẹt",
      lightMeterStatus: "Hoạt động chính xác, đèn LED rõ cả 3 mức +, o, -",
      opticsCondition: "Kính trước sau sạch đẹp, không mốc, vài hạt bụi siêu nhỏ không ảnh hưởng ảnh",
      lightSealCondition: "Mút chắn sáng mới thay tại tiệm cách đây 2 tháng",
      mountType: "Ngàm Nikon F (AI / AI-S)",
    },
    priceVnd: 8900000,
    allowPriceOffer: true,
    allowSwap: true,
    preferredSwapItems: "Ưu tiên giao lưu Contax G1 hoặc Leica M39 + bù trừ hợp lý",
    provinceCode: "79",
    districtCode: "760",
    status: "PUBLISHED",
    images: [
      {
        id: "demo-img-fm2-1",
        imageUrl:
          "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 0,
      },
      {
        id: "demo-img-fm2-2",
        imageUrl:
          "https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 1,
      },
      {
        id: "demo-img-fm2-3",
        imageUrl:
          "https://images.unsplash.com/photo-1495707902641-75cac588d2e9?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 2,
      },
    ],
    sellerProfile: {
      userId: "demo-seller-minh-quan",
      fullName: "Nguyễn Minh Quân",
      avatarUrl: null,
      joinedAt: "2024-03-15T00:00:00Z",
      avgSellerRating: 4.9,
      totalCompletedSales: 14,
      itemAsDescribedRate: 100,
    },
    activeOfferCount: 2,
    createdAt: "2026-11-12T08:00:00Z",
    isDemo: true,
  },
  {
    id: "demo-listing-leica-m6",
    slug: "leica-m6-ttl-072-black-chrome",
    title: "Leica M6 TTL 0.72 Black Chrome kèm hộp zin sưu tầm",
    description:
      "Thân máy ngắm thẳng Leica M6 TTL 0.72 màu đen nhám bản 1999, giữ gìn trong tủ chống ẩm 45%. Điểm vàng rangefinder rõ nét, trùng điểm chính xác cả vô cực lẫn 0.7m. Đo sáng chính xác, cơ lên phim êm mượt đặc trưng dòng M.",
    category: "RANGEFINDER",
    brand: "Leica",
    modelName: "M6 TTL 0.72",
    conditionGrade: "MINT",
    technicalSpecs: {
      shutterSpeedAccuracy: "Êm và chính xác toàn dải 1s – 1/1000s",
      lightMeterStatus: "Đo sáng chuẩn TTL 2 mũi tên đỏ rất nhạy",
      opticsCondition: "Khung ngắm sáng trong, điểm vàng nét căng, không tách lớp",
      lightSealCondition: "Rèm vải zin đẹp hoàn hảo, không lọt sáng",
      mountType: "Ngàm Leica M",
    },
    priceVnd: 54500000,
    allowPriceOffer: true,
    allowSwap: false,
    preferredSwapItems: null,
    provinceCode: "79",
    districtCode: "770",
    status: "PUBLISHED",
    images: [
      {
        id: "demo-img-m6-1",
        imageUrl:
          "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 0,
      },
      {
        id: "demo-img-m6-2",
        imageUrl:
          "https://images.unsplash.com/photo-1452780212940-6f5c0d14d848?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 1,
      },
    ],
    sellerProfile: {
      userId: "demo-seller-hoang-anh",
      fullName: "Trần Hoàng Anh",
      avatarUrl: null,
      joinedAt: "2023-11-01T00:00:00Z",
      avgSellerRating: 5.0,
      totalCompletedSales: 21,
      itemAsDescribedRate: 100,
    },
    activeOfferCount: 1,
    createdAt: "2026-11-18T10:30:00Z",
    isDemo: true,
  },
  {
    id: "demo-listing-olympus-mju2",
    slug: "olympus-mju-ii-35mm-f28-champagne",
    title: "Olympus Mju II (Stylus Epic) 35mm f/2.8 Champagne",
    description:
      "Máy du lịch huyền thoại nhỏ gọn bỏ túi, ống kính 35mm f/2.8 cực nét. Mọi chức năng tự động lấy nét, flash, hẹn giờ, đọc DX code và tua phim hoạt động hoàn hảo. Đã test qua 3 cuộn Kodak Gold, ảnh ra nét căng.",
    category: "POINT_AND_SHOOT",
    brand: "Olympus",
    modelName: "Mju II 35mm f/2.8",
    conditionGrade: "EXCELLENT",
    technicalSpecs: {
      shutterSpeedAccuracy: "Tự động theo sáng mượt mà, phản hồi bấm chụp nhanh",
      lightMeterStatus: "Đo sáng đa vùng và đo sáng điểm (Spot) chuẩn",
      opticsCondition: "Kính Zuiko 35mm f/2.8 sạch bong, không trầy xước",
      lightSealCondition: "Gioăng chống văng nước và mút buồng phim còn tốt",
      mountType: "Ống kính liền 35mm f/2.8",
    },
    priceVnd: 5600000,
    allowPriceOffer: true,
    allowSwap: true,
    preferredSwapItems: "Nhận đổi Olympus OM-1n hoặc Rollei 35",
    provinceCode: "01",
    districtCode: "002",
    status: "PUBLISHED",
    images: [
      {
        id: "demo-img-mju-1",
        imageUrl:
          "https://images.unsplash.com/photo-1510127034890-ba27508e9f1c?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 0,
      },
    ],
    sellerProfile: {
      userId: "demo-seller-khanh-linh",
      fullName: "Phạm Khánh Linh",
      avatarUrl: null,
      joinedAt: "2024-08-20T00:00:00Z",
      avgSellerRating: 4.8,
      totalCompletedSales: 8,
      itemAsDescribedRate: 98,
    },
    activeOfferCount: 3,
    createdAt: "2026-11-20T09:15:00Z",
    isDemo: true,
  },
  {
    id: "demo-listing-hasselblad-500cm",
    slug: "hasselblad-500cm-carl-zeiss-80mm",
    title: "Hasselblad 500C/M kèm Carl Zeiss Planar 80mm f/2.8 & Back A12",
    description:
      "Bộ máy khổ trung 6x6 kinh điển gồm thân 500C/M, gù ngắm WLF sáng trong, ống kính Zeiss Planar 80mm f/2.8 T* và back phim A12 trùng số. Vòng kéo màn trập êm, không kẹt gương, khoảng cách khung ảnh trên A12 đều tăm tắp.",
    category: "MEDIUM_FORMAT",
    brand: "Hasselblad",
    modelName: "500C/M + Planar 80mm f/2.8",
    conditionGrade: "VERY_GOOD",
    technicalSpecs: {
      shutterSpeedAccuracy: "Màn trập lá Compur trên ống kính chuẩn từ 1s – 1/500s",
      lightMeterStatus: "Thân máy cơ hoàn toàn không dùng pin",
      opticsCondition: "Thấu kính T* trong vắt, màn gương Acute-Matte sáng rõ",
      lightSealCondition: "Mút khe dark-slide trên back A12 vừa thay mới",
      mountType: "Ngàm Hasselblad V",
    },
    priceVnd: 42000000,
    allowPriceOffer: true,
    allowSwap: true,
    preferredSwapItems: "Có thể giao lưu Mamiya 7 hoặc Leica Summilux 35mm",
    provinceCode: "79",
    districtCode: "768",
    status: "PUBLISHED",
    images: [
      {
        id: "demo-img-hassy-1",
        imageUrl:
          "https://images.unsplash.com/photo-1495121553079-4c61bcce1894?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 0,
      },
    ],
    sellerProfile: {
      userId: "demo-seller-duc-thinh",
      fullName: "Lê Đức Thịnh",
      avatarUrl: null,
      joinedAt: "2024-01-12T00:00:00Z",
      avgSellerRating: 4.9,
      totalCompletedSales: 11,
      itemAsDescribedRate: 100,
    },
    activeOfferCount: 0,
    createdAt: "2026-11-22T14:20:00Z",
    isDemo: true,
  },
  {
    id: "demo-listing-canon-ae1",
    slug: "canon-ae1-program-fd-50mm-f18",
    title: "Canon AE-1 Program kèm ống kính Canon FD 50mm f/1.8 SC",
    description:
      "Máy SLR quốc dân cực dễ làm quen cho người mới bắt đầu chụp phim. Có chế độ Program tự động tốc khẩu lẫn chỉnh tay hoàn toàn. Không bị tiếng ho (shutter squeak), đo sáng đèn số đỏ rõ nét.",
    category: "SLR",
    brand: "Canon",
    modelName: "AE-1 Program",
    conditionGrade: "USER_GOOD",
    technicalSpecs: {
      shutterSpeedAccuracy: "Đã tra dầu chuẩn, không rít tiếng màn trập",
      lightMeterStatus: "Hoạt động tốt với pin 4LR44 mới lắp",
      opticsCondition: "Kính FD 50mm f/1.8 sạch, khẩu nảy tanh tách",
      lightSealCondition: "Mút buồng phim và giảm chấn gương đã thay mới",
      mountType: "Ngàm Canon FD",
    },
    priceVnd: 3450000,
    allowPriceOffer: true,
    allowSwap: false,
    preferredSwapItems: null,
    provinceCode: "01",
    districtCode: "006",
    status: "PUBLISHED",
    images: [
      {
        id: "demo-img-ae1-1",
        imageUrl:
          "https://images.unsplash.com/photo-1519638831568-d9897f54ed69?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 0,
      },
    ],
    sellerProfile: {
      userId: "demo-seller-tuan-kiet",
      fullName: "Võ Tuấn Kiệt",
      avatarUrl: null,
      joinedAt: "2025-02-04T00:00:00Z",
      avgSellerRating: 4.7,
      totalCompletedSales: 6,
      itemAsDescribedRate: 96,
    },
    activeOfferCount: 1,
    createdAt: "2026-11-24T11:00:00Z",
    isDemo: true,
  },
  {
    id: "demo-listing-rolleiflex-35f",
    slug: "rolleiflex-35f-planar-75mm-tlr",
    title: "Rolleiflex 3.5F Planar 75mm f/3.5 — Máy hai mắt sưu tầm",
    description:
      "Máy hai mắt TLR kinh điển với ống kính Carl Zeiss Planar 75mm f/3.5 cho bokeh xoáy mềm và chuyển sắc mượt. Đo sáng kim trên thân vẫn lên đều ngoài trời, tay quay lên phim đếm khung chuẩn.",
    category: "TLR",
    brand: "Rollei",
    modelName: "Rolleiflex 3.5F",
    conditionGrade: "NEAR_MINT",
    technicalSpecs: {
      shutterSpeedAccuracy: "Synchro-Compur 1s – 1/500s chuẩn từng nấc",
      lightMeterStatus: "Đo sáng selenium còn nhạy đúng sáng ban ngày",
      opticsCondition: "Viewing & Taking lens Planar sáng trong, coating tím nguyên vẹn",
      lightSealCondition: "Buồng phim sạch đẹp không hở sáng",
      mountType: "Bayonet II (Bay II)",
    },
    priceVnd: 31500000,
    allowPriceOffer: false,
    allowSwap: true,
    preferredSwapItems: "Đổi Leica M4 Chrome hoặc Nikon SP",
    provinceCode: "48",
    districtCode: "492",
    status: "PUBLISHED",
    images: [
      {
        id: "demo-img-tlr-1",
        imageUrl:
          "https://images.unsplash.com/photo-1500634245200-e5245c7574ef?auto=format&fit=crop&w=1200&q=85",
        sortOrder: 0,
      },
    ],
    sellerProfile: {
      userId: "demo-seller-ngoc-han",
      fullName: "Đặng Ngọc Hân",
      avatarUrl: null,
      joinedAt: "2024-06-18T00:00:00Z",
      avgSellerRating: 5.0,
      totalCompletedSales: 9,
      itemAsDescribedRate: 100,
    },
    activeOfferCount: 0,
    createdAt: "2026-11-26T16:40:00Z",
    isDemo: true,
  },
];

export function toListingSummary(detail: ListingDetail): ListingSummary {
  return {
    listingId: detail.id,
    sellerUserId: detail.sellerProfile.userId,
    slug: detail.slug,
    title: detail.title,
    category: detail.category,
    brand: detail.brand,
    modelName: detail.modelName,
    conditionGrade: detail.conditionGrade,
    priceVnd: detail.priceVnd,
    allowPriceOffer: detail.allowPriceOffer,
    allowSwap: detail.allowSwap,
    preferredSwapItems: detail.preferredSwapItems,
    thumbnailUrl: detail.images[0]?.imageUrl || null,
    provinceCode: detail.provinceCode,
    districtCode: detail.districtCode,
    status: detail.status,
    createdAt: detail.createdAt || undefined,
    isDemo: detail.isDemo,
  };
}
