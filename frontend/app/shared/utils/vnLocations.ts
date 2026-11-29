export interface WardOption {
  code: string;
  name: string;
}

export interface DistrictOption {
  code: string;
  name: string;
  wards: WardOption[];
}

export interface ProvinceOption {
  code: string;
  name: string;
  shortName: string;
  lat: number;
  lon: number;
  districts: DistrictOption[];
}

export const VN_PROVINCES: ProvinceOption[] = [
  {
    code: "79",
    name: "TP. Hồ Chí Minh",
    shortName: "Sài Gòn",
    lat: 10.7769,
    lon: 106.7009,
    districts: [
      {
        code: "760",
        name: "Quận 1",
        wards: [
          { code: "26734", name: "Phường Bến Nghé" },
          { code: "26737", name: "Phường Bến Thành" },
          { code: "26740", name: "Phường Đa Kao" },
          { code: "26743", name: "Phường Tân Định" },
        ],
      },
      {
        code: "770",
        name: "Quận 3",
        wards: [
          { code: "27124", name: "Phường Võ Thị Sáu" },
          { code: "27130", name: "Phường 4" },
          { code: "27136", name: "Phường 11" },
        ],
      },
      {
        code: "771",
        name: "Quận 10",
        wards: [
          { code: "27178", name: "Phường 12" },
          { code: "27181", name: "Phường 14" },
          { code: "27184", name: "Phường 15" },
        ],
      },
      {
        code: "765",
        name: "Quận Bình Thạnh",
        wards: [
          { code: "26911", name: "Phường 19" },
          { code: "26917", name: "Phường 22" },
          { code: "26920", name: "Phường 25" },
        ],
      },
      {
        code: "768",
        name: "Quận Phú Nhuận",
        wards: [
          { code: "27067", name: "Phường 7" },
          { code: "27076", name: "Phường 10" },
          { code: "27082", name: "Phường 15" },
        ],
      },
      {
        code: "769",
        name: "TP. Thủ Đức",
        wards: [
          { code: "26800", name: "Phường Thảo Điền" },
          { code: "26806", name: "Phường An Phú" },
        ],
      },
    ],
  },
  {
    code: "01",
    name: "Hà Nội",
    shortName: "Hà Nội",
    lat: 21.0285,
    lon: 105.8542,
    districts: [
      {
        code: "002",
        name: "Quận Hoàn Kiếm",
        wards: [
          { code: "00037", name: "Phường Hàng Bạc" },
          { code: "00046", name: "Phường Tràng Tiền" },
          { code: "00052", name: "Phường Cửa Nam" },
        ],
      },
      {
        code: "001",
        name: "Quận Ba Đình",
        wards: [
          { code: "00001", name: "Phường Phúc Xá" },
          { code: "00010", name: "Phường Điện Biên" },
          { code: "00019", name: "Phường Ngọc Khánh" },
        ],
      },
      {
        code: "006",
        name: "Quận Đống Đa",
        wards: [
          { code: "00181", name: "Phường Láng Hạ" },
          { code: "00199", name: "Phường Ô Chợ Dừa" },
          { code: "00226", name: "Phường Trung Liệt" },
        ],
      },
      {
        code: "007",
        name: "Quận Hai Bà Trưng",
        wards: [
          { code: "00256", name: "Phường Bùi Thị Xuân" },
          { code: "00277", name: "Phường Bách Khoa" },
        ],
      },
      {
        code: "005",
        name: "Quận Cầu Giấy",
        wards: [
          { code: "00157", name: "Phường Nghĩa Tân" },
          { code: "00166", name: "Phường Dịch Vọng" },
          { code: "00175", name: "Phường Trung Hòa" },
        ],
      },
    ],
  },
  {
    code: "48",
    name: "Đà Nẵng",
    shortName: "Đà Nẵng",
    lat: 16.0544,
    lon: 108.2022,
    districts: [
      {
        code: "492",
        name: "Quận Hải Châu",
        wards: [
          { code: "20206", name: "Phường Hải Châu I" },
          { code: "20215", name: "Phường Thạch Thang" },
        ],
      },
      {
        code: "493",
        name: "Quận Sơn Trà",
        wards: [
          { code: "20263", name: "Phường An Hải Bắc" },
          { code: "20272", name: "Phường Phước Mỹ" },
        ],
      },
    ],
  },
  {
    code: "68",
    name: "Lâm Đồng",
    shortName: "Đà Lạt",
    lat: 11.9404,
    lon: 108.4583,
    districts: [
      {
        code: "672",
        name: "TP. Đà Lạt",
        wards: [
          { code: "24769", name: "Phường 1" },
          { code: "24775", name: "Phường 3" },
        ],
      },
    ],
  },
  {
    code: "92",
    name: "Cần Thơ",
    shortName: "Cần Thơ",
    lat: 10.0452,
    lon: 105.7469,
    districts: [
      {
        code: "916",
        name: "Quận Ninh Kiều",
        wards: [
          { code: "31117", name: "Phường Tân An" },
          { code: "31126", name: "Phường Xuân Khánh" },
        ],
      },
    ],
  },
  {
    code: "46",
    name: "Thừa Thiên Huế",
    shortName: "Huế",
    lat: 16.4637,
    lon: 107.5909,
    districts: [
      {
        code: "474",
        name: "TP. Huế",
        wards: [
          { code: "19744", name: "Phường Vĩnh Ninh" },
          { code: "19753", name: "Phường Phú Hội" },
        ],
      },
    ],
  },
];

const EXTRA_PROVINCE_NAMES: Record<string, string> = {
  "31": "Hải Phòng",
  "56": "Khánh Hòa",
  "68": "Lâm Đồng",
  "74": "Bình Dương",
  "75": "Đồng Nai",
  "77": "Bà Rịa - Vũng Tàu",
  "92": "Cần Thơ",
};

export function getProvinceName(code?: string | null): string {
  if (!code) return "Toàn quốc";
  const found = VN_PROVINCES.find((p) => p.code === code);
  if (found) return found.name;
  return EXTRA_PROVINCE_NAMES[code] || "Việt Nam";
}

export function getDistrictName(provinceCode?: string | null, districtCode?: string | null): string {
  if (!districtCode) return "";
  const province = VN_PROVINCES.find((p) => p.code === provinceCode);
  const inProvince = province?.districts.find((d) => d.code === districtCode);
  if (inProvince) return inProvince.name;
  for (const p of VN_PROVINCES) {
    const match = p.districts.find((d) => d.code === districtCode);
    if (match) return match.name;
  }
  return "";
}

export function getWardName(
  provinceCode?: string | null,
  districtCode?: string | null,
  wardCode?: string | null
): string {
  if (!wardCode) return "";
  for (const p of VN_PROVINCES) {
    if (provinceCode && p.code !== provinceCode) continue;
    for (const d of p.districts) {
      if (districtCode && d.code !== districtCode) continue;
      const ward = d.wards.find((w) => w.code === wardCode);
      if (ward) return ward.name;
    }
  }
  return "";
}

export function formatLocationArea(
  provinceCode?: string | null,
  districtCode?: string | null,
  wardCode?: string | null
): string {
  const parts = [
    getWardName(provinceCode, districtCode, wardCode),
    getDistrictName(provinceCode, districtCode),
    getProvinceName(provinceCode),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Việt Nam";
}
