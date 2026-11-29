import crypto from "node:crypto";

// ---------- Deterministic PRNG & SQL Helpers ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeUuid(nsHex8, index) {
  const num = String(index).padStart(12, "0");
  return `${nsHex8}-0000-4000-8000-${num}`;
}

function sha256Hex(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

function sqlStr(val) {
  if (val === null || val === undefined) return "NULL";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlJson(obj) {
  return `${sqlStr(JSON.stringify(obj))}::jsonb`;
}

function sqlTs(daysAgo, hoursOffset = 0) {
  const totalHours = Math.round(daysAgo * 24 + hoursOffset);
  if (totalHours >= 0) {
    return `now() - interval '${totalHours} hours'`;
  }
  return `now() + interval '${Math.abs(totalHours)} hours'`;
}

function sqlDate(daysAgo) {
  if (daysAgo >= 0) {
    return `CURRENT_DATE - ${daysAgo}`;
  }
  return `CURRENT_DATE + ${Math.abs(daysAgo)}`;
}

function buildBatchInserts(table, columns, rows, conflictClause, batchSize = 200) {
  const chunks = [];
  const colList = columns.join(", ");
  for (let i = 0; i < rows.length; i += batchSize) {
    const slice = rows.slice(i, i + batchSize);
    const valuesSql = slice.map((r) => `(${r.join(", ")})`).join(",\n");
    chunks.push(`INSERT INTO ${table} (${colList})\nVALUES\n${valuesSql}\n${conflictClause};`);
  }
  return chunks;
}

function makeNormalizedVectorLiteral(seedInt, dims = 768) {
  const r = mulberry32(seedInt ^ 0x9e3779b9);
  const arr = new Array(dims);
  let sumSq = 0;
  for (let i = 0; i < dims; i++) {
    const v = r() * 2 - 1;
    arr[i] = v;
    sumSq += v * v;
  }
  const invNorm = 1 / Math.sqrt(sumSq || 1);
  for (let i = 0; i < dims; i++) {
    arr[i] = (arr[i] * invNorm).toFixed(4);
  }
  return `'[${arr.join(",")}]'::vector`;
}

function slugifyVi(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// ---------- Vietnamese Analog Photography Domain Dictionaries ----------
const LAST_NAMES = [
  "Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng",
  "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý", "Trịnh", "Đinh", "Đoàn", "Mai"
];
const MIDDLE_NAMES = [
  "Gia", "Minh", "Hoàng", "Thanh", "Ngọc", "Thảo", "Khánh", "Quốc", "Anh", "Đức",
  "Bảo", "Phương", "Tuấn", "Hải", "Nhật", "Văn", "Thị", "Hữu", "Xuân", "Kim"
];
const FIRST_NAMES = [
  "Huy", "Quân", "Nam", "Tùng", "Linh", "Trang", "Anh", "Khôi", "Dũng", "vy",
  "Hiếu", "Long", "Hà", "Nhi", "Kiên", "Phúc", "Thịnh", "Nguyên", "Đạt", "Vy",
  "Trung", "Bình", "Cường", "Sơn", "Yến", "Ngân", "Tâm", "Hòa", "Khang", "Tú"
];

const LOCATIONS = [
  { provinceCode: "79", districtCode: "760", city: "TP. Hồ Chí Minh", district: "Quận 1", lat: 10.7769, lon: 106.7009, streets: ["Nguyễn Đình Chiểu", "Trần Cao Vân", "Hai Bà Trưng", "Nguyễn Du", "Mạc Đĩnh Chi"] },
  { provinceCode: "79", districtCode: "770", city: "TP. Hồ Chí Minh", district: "Quận 3", lat: 10.7842, lon: 106.6844, streets: ["Võ Văn Tần", "Lê Văn Sỹ", "Nguyễn Thị Minh Khai", "Tú Xương", "Nam Kỳ Khởi Nghĩa"] },
  { provinceCode: "79", districtCode: "765", city: "TP. Hồ Chí Minh", district: "Quận Bình Thạnh", lat: 10.8038, lon: 106.7144, streets: ["Phan Đăng Lưu", "Xô Viết Nghệ Tĩnh", "Đinh Bộ Lĩnh", "Vũ Huy Tấn", "Lê Quang Định"] },
  { provinceCode: "79", districtCode: "768", city: "TP. Hồ Chí Minh", district: "Quận Phú Nhuận", lat: 10.7992, lon: 106.6803, streets: ["Phan Xích Long", "Huỳnh Văn Bánh", "Nguyễn Văn Trỗi", "Trần Huy Liệu", "Đào Duy Anh"] },
  { provinceCode: "79", districtCode: "769", city: "TP. Hồ Chí Minh", district: "TP. Thủ Đức", lat: 10.8494, lon: 106.7537, streets: ["Thảo Điền", "Xuân Thủy", "Võ Văn Ngân", "Đỗ Xuân Hợp", "Lê Văn Việt"] },
  { provinceCode: "01", districtCode: "001", city: "Hà Nội", district: "Quận Ba Đình", lat: 21.0358, lon: 105.8266, streets: ["Đội Cấn", "Phan Đình Phùng", "Kim Mã", "Hoàng Diệu", "Giảng Võ"] },
  { provinceCode: "01", districtCode: "002", city: "Hà Nội", district: "Quận Hoàn Kiếm", lat: 21.0285, lon: 105.8542, streets: ["Hàng Bông", "Lý Thường Kiệt", "Tràng Tiền", "Hàng Trống", "Quán Sứ"] },
  { provinceCode: "01", districtCode: "006", city: "Hà Nội", district: "Quận Đống Đa", lat: 21.0181, lon: 105.8292, streets: ["Tây Sơn", "Chùa Bộc", "Thái Hà", "Xã Đàn", "Đặng Tiến Đông"] },
  { provinceCode: "01", districtCode: "003", city: "Hà Nội", district: "Quận Tây Hồ", lat: 21.0695, lon: 105.8235, streets: ["Xuân Diệu", "Quảng An", "Thụy Khuê", "Âu Cơ", "Võ Chí Công"] },
  { provinceCode: "48", districtCode: "492", city: "Đà Nẵng", district: "Quận Hải Châu", lat: 16.0681, lon: 108.2211, streets: ["Phan Châu Trinh", "Bạch Đằng", "Lê Duẩn", "Nguyễn Văn Linh", "Trần Phú"] },
  { provinceCode: "68", districtCode: "672", city: "Lâm Đồng", district: "TP. Đà Lạt", lat: 11.9404, lon: 108.4583, streets: ["Trần Phú", "Phan Đình Phùng", "Hồ Tùng Mậu", "Ba Tháng Hai", "Nguyễn Chí Thanh"] },
  { provinceCode: "46", districtCode: "474", city: "Thừa Thiên Huế", district: "TP. Huế", lat: 16.4637, lon: 107.5909, streets: ["Lê Lợi", "Hùng Vương", "Trần Hưng Đạo", "Nguyễn Huệ", "Bến Nghé"] },
  { provinceCode: "92", districtCode: "916", city: "Cần Thơ", district: "Quận Ninh Kiều", lat: 10.0342, lon: 105.7876, streets: ["Hai Bà Trưng", "30 Tháng 4", "Nguyễn Trãi", "Hòa Bình", "Mậu Thân"] }
];

const LAB_PREFIXES = [
  "Tiệm Phim", "Buồng Tối", "Phòng Lab", "Xưởng Phim", "Góc Analog", "Trạm Scan",
  "Silver Halide", "Grain & Light", "Zone", "Cửa Tiệm", "Lumen", "Hạt Bạc"
];
const LAB_SUFFIXES = [
  "Sài Gòn", "Phố Cổ", "Hồ Gươm", "Đà Lạt", "Sông Hàn", "Cổ Điển", "Chợ Lớn",
  "Tây Hồ", "Thảo Điền", "Nắng Mai", "Sương Sớm", "Bến Thành", "Tràng Tiền", "Ngọc Hà"
];
const SCANNER_SETS = [
  ["NORITSU_HS1800", "FRONTIER_SP3000"],
  ["NORITSU_HS1800", "DSLR"],
  ["FRONTIER_SP3000"],
  ["NORITSU_HS1800"],
  ["DSLR", "HASSELBLAD_FLEXTIGHT"],
  ["FRONTIER_SP3000", "DSLR"]
];
const CAMERA_MODELS = [
  { brand: "Nikon", model: "FM2n + Nikkor 50mm f/1.4 AI-S", price: 8900000, mount: "Ngàm Nikon F" },
  { brand: "Nikon", model: "F3 HP + 35mm f/2 AI-S", price: 14500000, mount: "Ngàm Nikon F" },
  { brand: "Nikon", model: "FE2 Chrome Body", price: 6200000, mount: "Ngàm Nikon F" },
  { brand: "Leica", model: "M6 TTL 0.72 Black", price: 58500000, mount: "Ngàm Leica M" },
  { brand: "Leica", model: "M4-P Silver Chrome", price: 42000000, mount: "Ngàm Leica M" },
  { brand: "Canon", model: "AE-1 Program + FD 50mm f/1.4", price: 4800000, mount: "Ngàm Canon FD" },
  { brand: "Canon", model: "New F-1 AE Finder", price: 11200000, mount: "Ngàm Canon FD" },
  { brand: "Olympus", model: "OM-1n + Zuiko 50mm f/1.8", price: 5400000, mount: "Ngàm Olympus OM" },
  { brand: "Olympus", model: "OM-4Ti Titanium", price: 12800000, mount: "Ngàm Olympus OM" },
  { brand: "Pentax", model: "K1000 SE + SMC 50mm f/1.7", price: 4200000, mount: "Ngàm Pentax K" },
  { brand: "Pentax", model: "MX Black + 40mm f/2.8 Pancake", price: 6700000, mount: "Ngàm Pentax K" },
  { brand: "Contax", model: "T2 Titanium Silver", price: 23500000, mount: "Ống kính liền 38mm f/2.8" },
  { brand: "Contax", model: "G2 + Planar 45mm f/2", price: 32500000, mount: "Ngàm Contax G" },
  { brand: "Minolta", model: "X-700 + Rokkor 50mm f/1.4", price: 4600000, mount: "Ngàm Minolta MD" },
  { brand: "Rollei", model: "Rolleiflex 3.5F Planar 120", price: 34200000, mount: "Khổ trung 120 (6x6)" },
  { brand: "Hasselblad", model: "500C/M + Planar 80mm f/2.8", price: 46000000, mount: "Ngàm Hasselblad V" },
  { brand: "Mamiya", model: "RB67 Pro-S + Sekor C 90mm", price: 19500000, mount: "Khổ trung 120 (6x7)" },
  { brand: "Yashica", model: "Mat-124G TLR 80mm f/3.5", price: 9800000, mount: "Khổ trung 120 (6x6)" }
];
const LENS_MODELS = [
  { brand: "Nikon", model: "Nikkor 50mm f/1.4 AI-S", price: 4500000, mount: "Nikon F" },
  { brand: "Carl Zeiss", model: "Planar T* 50mm f/1.4 C/Y", price: 7400000, mount: "Contax/Yashica" },
  { brand: "Leica", model: "Summicron-M 35mm f/2 ASPH", price: 52000000, mount: "Leica M" },
  { brand: "Canon", model: "FD 50mm f/1.4 S.S.C", price: 2900000, mount: "Canon FD" },
  { brand: "Olympus", model: "Zuiko 28mm f/2.8 MC", price: 3200000, mount: "Olympus OM" },
  { brand: "Pentax", model: "SMC Pentax-M 50mm f/1.7", price: 1850000, mount: "Pentax K" },
  { brand: "Minolta", model: "MC Rokkor-PF 58mm f/1.4", price: 2700000, mount: "Minolta SR/MD" }
];
const FILM_PACKS = [
  { brand: "Kodak", model: "Portra 400 35mm (Hộp 5 cuộn)", price: 1850000, desc: "Date 2027, bảo quản tủ mát 12°C" },
  { brand: "Kodak", model: "Gold 200 35mm (Combo 3 cuộn)", price: 780000, desc: "Màu ấm dịu nắng, 36 kiểu/cuộn" },
  { brand: "CineStill", model: "800T Tungsten 35mm (2 cuộn)", price: 820000, desc: "Chụp đêm đèn neon quầng halation đỏ" },
  { brand: "Ilford", model: "HP5 Plus 400 35mm (5 cuộn)", price: 1150000, desc: "Phim đen trắng dải chuyển mịn, dễ push" },
  { brand: "Fujifilm", model: "Superia X-TRA 400 (3 cuộn)", price: 840000, desc: "Tone xanh lá cổ điển, 36 kiểu" }
];
const FLASH_ACCESSORIES = [
  { brand: "Contax", model: "TLA 200 Flash Silver", price: 3900000 },
  { brand: "Nikon", model: "SB-24 AF Speedlight", price: 1650000 },
  { brand: "Sekonic", model: "L-308X-U Flashmate Light Meter", price: 5400000 },
  { brand: "Peak Design", model: "Slide Lite Camera Strap", price: 1150000 }
];
const DARKROOM_ITEMS = [
  { brand: "Paterson", model: "Super System 4 Tank (2 Reel)", price: 780000 },
  { brand: "Jobo", model: "1520 UniTank + 2 Spiral Reels", price: 1950000 },
  { brand: "Kaiser", model: "8x Illuminated Film Loupe", price: 1250000 },
  { brand: "CineStill", model: "Cs41 Liquid Color Developing Kit", price: 960000 }
];

const EXTRA_FILM_STOCKS = [
  ["KODAK_PORTRA_800", "Kodak", "Kodak Portra 800", 800, "FMT_135", "C41", "Ấm áp, giữ chi tiết thiếu sáng", "Mịn mượt", ["chân dung", "thiếu sáng"]],
  ["KODAK_PORTRA_160_135", "Kodak", "Kodak Portra 160", 160, "FMT_135", "C41", "Tông da tự nhiên, tương phản thấp", "Siêu mịn", ["chân dung", "studio"]],
  ["KODAK_PORTRA_400_120", "Kodak", "Kodak Portra 400 (Khổ 120)", 400, "FMT_120", "C41", "Màu da dịu, dải sáng rộng", "Siêu mịn", ["khổ 120", "chân dung"]],
  ["KODAK_GOLD_200_120", "Kodak", "Kodak Gold 200 (Khổ 120)", 200, "FMT_120", "C41", "Nắng vàng cổ điển, ấm áp", "Mịn vừa", ["khổ 120", "phong cảnh"]],
  ["KODAK_COLORPLUS_200", "Kodak", "Kodak ColorPlus 200", 200, "FMT_135", "C41", "Hoài cổ hơi ngả vàng ấm", "Hạt nhẹ", ["đời thường", "tiết kiệm"]],
  ["KODAK_PRO_IMAGE_100", "Kodak", "Kodak Pro Image 100", 100, "FMT_135", "C41", "Trung tính ấm, nịnh da", "Mịn", ["du lịch", "nắng đẹp"]],
  ["KODAK_TRIX_400", "Kodak", "Kodak Tri-X 400", 400, "FMT_135", "BW", "Đen trắng tương phản mạnh", "Hạt cổ điển", ["đen trắng", "đường phố"]],
  ["KODAK_TRIX_400_120", "Kodak", "Kodak Tri-X 400 (Khổ 120)", 400, "FMT_120", "BW", "Tương phản giàu khối 6x6", "Hạt mịn 120", ["khổ 120", "đen trắng"]],
  ["KODAK_TMAX_100", "Kodak", "Kodak T-Max 100", 100, "FMT_135", "BW", "Đen trắng sắc nét chi tiết", "Cực mịn", ["đen trắng", "kiến trúc"]],
  ["KODAK_TMAX_400", "Kodak", "Kodak T-Max 400", 400, "FMT_135", "BW", "Dải xám mượt, hạt T-grain", "Mịn", ["đen trắng", "phóng sự"]],
  ["KODAK_VISION3_50D", "Kodak", "Kodak Vision3 50D", 50, "FMT_135", "ECN2", "Điện ảnh ban ngày độ nét cao", "Siêu mịn", ["ECN-2", "ban ngày"]],
  ["KODAK_VISION3_500T", "Kodak", "Kodak Vision3 500T", 500, "FMT_135", "ECN2", "Cân bằng Tungsten 3200K", "Mịn (ECN-2)", ["ECN-2", "ban đêm"]],
  ["KODAK_VISION3_200T", "Kodak", "Kodak Vision3 200T", 200, "FMT_135", "ECN2", "Ánh đèn nội thất ấm dịu", "Siêu mịn", ["ECN-2", "nội thất"]],
  ["KODAK_EKTACHROME_E100", "Kodak", "Kodak Ektachrome E100", 100, "FMT_135", "E6", "Dương bản màu sắc rực chuẩn", "Cực mịn", ["E-6", "phong cảnh"]],
  ["KODAK_EKTACHROME_E100_120", "Kodak", "Kodak Ektachrome E100 (120)", 100, "FMT_120", "E6", "Slide khổ trung trong trẻo", "Siêu mịn", ["E-6", "khổ 120"]],
  ["KODAK_EKTAR_100_120", "Kodak", "Kodak Ektar 100 (Khổ 120)", 100, "FMT_120", "C41", "Bão hòa cao cho thiên nhiên", "Cực mịn", ["khổ 120", "phong cảnh"]],
  ["FUJI_PRO_400H_120", "Fujifilm", "Fujifilm Pro 400H (120)", 400, "FMT_120", "C41", "Pastel dịu mát, xanh ngọc", "Siêu mịn", ["pastel", "khổ 120"]],
  ["FUJI_VELVIA_50", "Fujifilm", "Fujifilm Velvia 50", 50, "FMT_135", "E6", "Slide bão hòa rực rỡ phong cảnh", "Siêu mịn", ["E-6", "phong cảnh"]],
  ["FUJI_VELVIA_100", "Fujifilm", "Fujifilm Velvia 100", 100, "FMT_135", "E6", "Tương phản cao, màu sâu", "Siêu mịn", ["E-6", "hoàng hôn"]],
  ["FUJI_PROVIA_100F_120", "Fujifilm", "Fujifilm Provia 100F (120)", 100, "FMT_120", "E6", "Chuyển sắc trung thực studio", "Siêu mịn", ["E-6", "khổ 120"]],
  ["FUJI_ACROS_100_II", "Fujifilm", "Fujifilm Neopan Acros 100 II", 100, "FMT_135", "BW", "Đen trắng vùng tối sâu", "Cực mịn", ["đen trắng", "phơi sáng"]],
  ["FUJI_COLOR_100", "Fujifilm", "Fujifilm Industrial 100", 100, "FMT_135", "C41", "Xanh Fuji nhẹ nhàng đời thường", "Mịn vừa", ["đường phố", "Nhật Bản"]],
  ["FUJI_VENUS_800", "Fujifilm", "Fujifilm Superia Venus 800", 800, "FMT_135", "C41", "Ánh sáng hỗn hợp ban đêm", "Hạt vừa", ["ban đêm", "ISO cao"]],
  ["ILFORD_HP5_120", "Ilford", "Ilford HP5 Plus (Khổ 120)", 400, "FMT_120", "BW", "Đen trắng dải động rộng", "Hạt mịn 120", ["khổ 120", "đen trắng"]],
  ["ILFORD_FP4_125", "Ilford", "Ilford FP4 Plus 125", 125, "FMT_135", "BW", "Độ sắc nét cao trời nắng", "Mịn", ["đen trắng", "chân dung"]],
  ["ILFORD_FP4_125_120", "Ilford", "Ilford FP4 Plus 125 (120)", 125, "FMT_120", "BW", "Chi tiết phong cảnh khổ 120", "Siêu mịn", ["khổ 120", "đen trắng"]],
  ["ILFORD_DELTA_100", "Ilford", "Ilford Delta 100", 100, "FMT_135", "BW", "Core-shell grain hiện đại", "Cực mịn", ["đen trắng", "studio"]],
  ["ILFORD_DELTA_400", "Ilford", "Ilford Delta 400", 400, "FMT_135", "BW", "Sắc nét dù ở ISO 400", "Mịn", ["đen trắng", "đời thường"]],
  ["ILFORD_PAN_400", "Ilford", "Ilford Pan 400", 400, "FMT_135", "BW", "Đen trắng phổ thông dễ tráng", "Hạt vừa", ["đen trắng", "tiết kiệm"]],
  ["ILFORD_XP2_SUPER", "Ilford", "Ilford XP2 Super 400", 400, "FMT_135", "C41", "Đen trắng tráng bằng thuốc C-41", "Mịn", ["đen trắng", "C-41"]],
  ["CINESTILL_400D", "CineStill", "CineStill 400Dynamic", 400, "FMT_135", "C41", "Daylight dịu ấm không remjet", "Mịn", ["điện ảnh", "đa dụng"]],
  ["CINESTILL_50D", "CineStill", "CineStill 50Daylight", 50, "FMT_135", "C41", "Nắng gắt, màu phim điện ảnh", "Siêu mịn", ["ban ngày", "điện ảnh"]],
  ["CINESTILL_800T_120", "CineStill", "CineStill 800T (Khổ 120)", 800, "FMT_120", "C41", "Neon halation khổ trung", "Mịn", ["khổ 120", "ban đêm"]],
  ["CINESTILL_BWXX", "CineStill", "CineStill BwXX Double-X", 250, "FMT_135", "BW", "Đen trắng điện ảnh kinh điển", "Hạt nghệ thuật", ["đen trắng", "điện ảnh"]],
  ["LOMO_COLOR_400", "Lomography", "Lomography Color Negative 400", 400, "FMT_135", "C41", "Rực rỡ, tương phản vui mắt", "Hạt vừa", ["du lịch", "màu rực"]],
  ["LOMO_COLOR_800", "Lomography", "Lomography Color Negative 800", 800, "FMT_135", "C41", "Màu đêm tươi tắn giá hợp lý", "Hạt rõ", ["ban đêm", "đường phố"]],
  ["LOMO_METROPOLIS", "Lomography", "LomoChrome Metropolis", 200, "FMT_135", "C41", "Giảm bão hòa, xanh rêu đô thị", "Hạt rõ", ["đô thị", "nghệ thuật"]],
  ["LOMO_PURPLE", "Lomography", "LomoChrome Purple XR", 400, "FMT_135", "C41", "Chuyển sắc lá cây sang tím", "Hạt vừa", ["sáng tạo", "effect"]],
  ["FOMAPAN_100", "Foma", "Fomapan 100 Classic", 100, "FMT_135", "BW", "Đen trắng cổ điển Đông Âu", "Hạt truyền thống", ["đen trắng", "tiết kiệm"]],
  ["FOMAPAN_400", "Foma", "Fomapan 400 Action", 400, "FMT_135", "BW", "Tương phản cao, hạt đậm", "Hạt rõ", ["đen trắng", "đường phố"]],
  ["ROLLEI_RPX_400", "Rollei", "Rollei RPX 400", 400, "FMT_135", "BW", "Đen trắng dải sáng rộng", "Hạt mịn", ["đen trắng", "đa dụng"]],
  ["ROLLEI_RETRO_80S", "Rollei", "Rollei Retro 80S", 80, "FMT_135", "BW", "Độ tương phản sâu, nhạy hồng ngoại", "Siêu mịn", ["đen trắng", "phong cảnh"]],
  ["KENTMERE_400", "Kentmere", "Kentmere Pan 400", 400, "FMT_135", "BW", "Tập chụp đen trắng tiết kiệm", "Hạt vừa", ["đen trắng", "người mới"]],
  ["HARMAN_PHOENIX_200", "Harman", "Harman Phoenix 200", 200, "FMT_135", "C41", "Tương phản mạnh, halation cam", "Hạt đậm", ["thử nghiệm", "màu lạ"]],
  ["SANTA_COLOR_100", "SantaColor", "SantaColor 100", 100, "FMT_135", "C41", "Đỏ rực và xanh trời sâu", "Cực mịn", ["ban ngày", "phong cảnh"]],
  ["REFLX_800T", "Reflx Lab", "Reflx Lab 800T", 800, "FMT_135", "ECN2", "Phim cine 500T tẩy nhẹ remjet", "Mịn", ["ECN-2", "ban đêm"]],
  ["KODAK_PORTRA_400_SHEET", "Kodak", "Kodak Portra 400 (4x5 Sheet)", 400, "FMT_SHEET", "C41", "Large format 4x5 chi tiết cực cao", "Siêu mịn", ["large format", "studio"]],
  ["ILFORD_HP5_SHEET", "Ilford", "Ilford HP5 Plus (4x5 Sheet)", 400, "FMT_SHEET", "BW", "Large format đen trắng cổ điển", "Siêu mịn", ["large format", "đen trắng"]]
];

const LAB_REVIEW_COMMENTS = [
  "Màu scan trên Noritsu HS-1800 rất tự nhiên, giữ được chi tiết vùng sáng và không bị ám xanh.",
  "Lab nhận cuộn phim và trả link kho số đúng hẹn, file ảnh sạch bụi và cắt sleeve cẩn thận.",
  "Tráng ECN-2 sạch lớp than remjet, quầng đèn đêm lên đẹp không bị vệt hóa chất.",
  "Kỹ thuật viên tư vấn nhiệt tình về việc push +1 stop cho cuộn HP5 chụp thiếu sáng.",
  "Scan Frontier SP-3000 ra tông xanh hoài cổ rất ưng ý, đóng gói phim gốc trả lại kỹ càng.",
  "Thời gian xử lý nhanh hơn dự kiến, chất lượng độ nét 4000px đủ in ảnh cỡ lớn."
];

const MKT_REVIEW_COMMENTS = [
  "Máy hoạt động chuẩn từng tốc độ chậm, đo sáng nhạy, đóng gói chống sốc rất cẩn thận.",
  "Ống kính sạch sẽ đúng như mô tả, vòng khẩu nảy tách tách, giao hàng nhanh trong ngày.",
  "Hộp phim date xa bảo quản lạnh chuẩn, nhận hàng test thử cuộn đầu tiên lên màu rất đẹp.",
  "Người bán hỗ trợ kiểm tra kỹ trong 72h, tư vấn nhiệt tình cho người mới chơi máy cơ.",
  "Đúng mô tả 100%, ngoại hình còn đẹp hơn ảnh chụp, sẽ tiếp tục ủng hộ."
];

const DISCUSSION_TOPICS = [
  { type: "QUESTION_QA", title: "Đo sáng khi chụp ngược nắng với Kodak Gold 200 nên bù sáng bao nhiêu stop?", body: "Mình mới chụp máy cơ hoàn toàn không có Auto. Khi chụp chân dung ngược nắng chiều với Gold 200 thì nên đo sáng vào mặt hay mở thêm 1 khẩu ạ?" },
  { type: "QUESTION_QA", title: "Phim ECN-2 khác gì C-41 và có nên gửi tráng chung máy mini-lab không?", body: "Mình nghe nói phim điện ảnh có lớp than remjet phía sau. Nếu gửi tiệm dùng máy C-41 thông thường có làm hỏng phim hay ảnh hưởng chất lượng scan không?" },
  { type: "PHOTO_SHOWCASE", title: "Bộ ảnh sáng sớm Hồ Xuân Hương Đà Lạt — Portra 400 trên Nikon FM2n", body: "Chia sẻ vài khung hình từ cuộn phim vừa nhận từ phòng lab sáng nay. Rất thích độ chuyển sắc nhẹ nhàng ở vùng sương." },
  { type: "PHOTO_SHOWCASE", title: "Phố đêm Sài Gòn sau cơn mưa với CineStill 800T & Contax T2", body: "Lần đầu chụp ISO 800 cầm tay ở tốc 1/30s, hiệu ứng halation đỏ quanh bảng hiệu neon đúng chất điện ảnh." },
  { type: "DISCUSSION", title: "So sánh chi phí tự tráng đen trắng tại nhà vs gửi Lab chuyên nghiệp", body: "Nếu một tháng chụp khoảng 4–5 cuộn Ilford HP5 thì đầu tư tank Paterson và thuốc D-76 có tiết kiệm và ổn định hơn gửi tiệm không mọi người?" },
  { type: "DISCUSSION", title: "Kinh nghiệm bảo quản phim trong tủ chống ẩm vs ngăn mát tủ lạnh", body: "Thời tiết nồm ẩm ở Việt Nam dễ làm mốc phim nếu để ngoài quá lâu. Các bác thường bọc hộp kín rồi để ở nhiệt độ nào?" }
];

const COMMENTS_POOL = [
  "Với phim âm bản màu bạn cứ đo sáng vào vùng tối hoặc cộng thêm +1 stop cho an toàn, âm bản chịu dư sáng rất tốt.",
  "Tuyệt đối không cho phim còn lớp remjet vào bể tráng C-41 chung nhé, than đen sẽ bám đầy lên ảnh và làm bẩn thuốc của lab.",
  "Màu lên mịn và trong quá! Máy scan Noritsu giữ vùng highlight ở nền trời rất mượt.",
  "Mình đang dùng bình Paterson 2 reel với thuốc Rodinal pha 1+50, mỗi cuộn tính ra chỉ hơn 20k tiền hóa chất thôi.",
  "Nếu bảo quản trong tủ lạnh thì trước khi lắp vào máy bạn nhớ để phim ra ngoài khoảng 1–2 tiếng cho hết đọng hơi nước nhé.",
  "Bạn kiểm tra thử mút xốp ngay bản lề nắp lưng xem có bị mủn không, vệt sáng cam thường lọt từ cạnh sau màn trập.",
  "Góc chụp quá đẹp, độ nét của ống kính 50mm f/1.4 ở khẩu f/2.8 nhìn rất nổi khối."
];

const AI_QA_PAIRS = [
  {
    q: "Tôi muốn chụp phố đêm đèn neon ở Sài Gòn thì nên chọn loại phim nào và đặt ISO bao nhiêu?",
    a: "Bạn nên chọn **CineStill 800T** hoặc **Kodak Vision3 500T** (tráng ECN-2). Cả hai đều cân bằng trắng Tungsten 3200K cho ánh đèn nhân tạo. Bạn có thể chụp ở ISO 800 hoặc Push +1 lên ISO 1600 nếu cầm tay thiếu sáng."
  },
  {
    q: "Sự khác nhau giữa máy scan Noritsu HS-1800 và Fujifilm Frontier SP-3000 là gì?",
    a: "**Noritsu HS-1800** cho dải tương phản rộng, chi tiết vùng tối/sáng tốt và màu da trung tính ấm (rất hợp Portra 400). **Frontier SP-3000** cho độ tương phản cao hơn và tông xanh lá/xanh dương đặc trưng của phim Nhật."
  },
  {
    q: "Làm sao nhận biết phim bị hở sáng (light leak) hay lỗi tráng hóa chất?",
    a: "Vệt hở sáng do nắp lưng máy thường có màu **cam/đỏ** chạy dọc khung hình (ánh sáng đi từ mặt sau qua lớp nền phim), còn lọt sáng mặt trước cho vệt **trắng/xanh**. Lỗi hóa chất thường tạo vệt loang đều hoặc đốm nước khô dọc theo lỗ kéo phim."
  },
  {
    q: "Người mới tập chụp máy SLR cơ hoàn toàn nên bắt đầu từ cuộn phim nào?",
    a: "Bạn nên bắt đầu với **Kodak Gold 200** (nếu chụp ban ngày nắng đẹp) hoặc **Kodak UltraMax 400** (linh hoạt cả ngày lẫn trời râm). Nếu muốn học bố cục và ánh sáng, **Ilford HP5 Plus 400** đen trắng rất dễ kiểm soát và chịu sai sáng tốt."
  }
];

// ---------- Main Generator ----------
export function generateBulkSqlAndSearchDocs(ctx) {
  const {
    demoIds,
    demoLabs,
    demoListings,
    bcryptHash,
    roleIdByCode,
    existingStockIdByCode,
    poolAssets,
    storagePublicBaseUrl
  } = ctx;

  const rnd = mulberry32(20261129);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const randInt = (min, max) => min + Math.floor(rnd() * (max - min + 1));

  const sqlChunks = [];
  const summaryCounts = {};

  // =========================================================================
  // 1. MASTER CONFIGS & CATALOGS
  // =========================================================================
  const sysConfigs = [
    ["platform.name", "AnalogHub Vietnam", "STRING", "Tên hiển thị chính thức của nền tảng"],
    ["platform.currency", "VND", "STRING", "Đơn vị tiền tệ giao dịch mặc định"],
    ["escrow.marketplace.inspection_hours", "72", "INTEGER", "Số giờ kiểm tra hàng C2C trước khi giải ngân tự động"],
    ["escrow.lab_order.auto_release_hours", "48", "INTEGER", "Số giờ giữ tiền đơn tráng phim sau khi giao scan"],
    ["archive.raw_retention_days", "30", "INTEGER", "Số ngày lưu giữ file RAW độ phân giải gốc trên object storage"],
    ["archive.max_frames_per_roll", "72", "INTEGER", "Số khung hình tối đa cho một cuộn scan tải lên"],
    ["booking.unpaid_expiry_minutes", "30", "INTEGER", "Thời gian hết hạn thanh toán đơn đặt lịch lab"],
    ["booking.max_rolls_per_order", "20", "INTEGER", "Số cuộn tối đa trong một đơn đặt lịch"],
    ["marketplace.listing_ttl_days", "30", "INTEGER", "Số ngày hiển thị mặc định của tin đăng C2C"],
    ["marketplace.max_images_per_listing", "8", "INTEGER", "Số ảnh tối đa mỗi tin đăng marketplace"],
    ["marketplace.offer_expiry_hours", "48", "INTEGER", "Thời hạn phản hồi đề nghị mua/đổi đồ"],
    ["delivery.pickup_timeout_minutes", "45", "INTEGER", "Thời gian chờ tài xế nhận đơn trước khi timeout"],
    ["delivery.default_shipping_fee_vnd", "35000", "DECIMAL", "Phí vận chuyển nội thành tiêu chuẩn"],
    ["ai.rag.top_k", "5", "INTEGER", "Số đoạn tri thức RAG truy xuất cho mỗi câu hỏi"],
    ["ai.rag.min_similarity", "0.55", "DECIMAL", "Ngưỡng độ tương đồng cosine tối thiểu"],
    ["ai.qc.enabled", "true", "BOOLEAN", "Bật kiểm tra chất lượng ảnh scan tự động bằng CV + Vision"],
    ["ai.qc.dust_threshold", "25", "INTEGER", "Ngưỡng số hạt bụi cảnh báo ở Stage 1 CV"],
    ["community.moderation.auto_approve", "true", "BOOLEAN", "Tự động duyệt bài thảo luận từ tài khoản uy tín"],
    ["payout.min_withdraw_vnd", "100000", "DECIMAL", "Hạn mức rút tiền tối thiểu từ ví"],
    ["support.hotline", "1900-6868-film", "STRING", "Số điện thoại hỗ trợ khách hàng AnalogHub"]
  ];
  sqlChunks.push(...buildBatchInserts(
    "cfg_system_configurations",
    ["config_key", "config_value", "value_type", "description", "version"],
    sysConfigs.map((c) => [sqlStr(c[0]), sqlStr(c[1]), sqlStr(c[2]), sqlStr(c[3]), 0]),
    "ON CONFLICT (config_key) DO NOTHING",
    50
  ));
  summaryCounts.cfg_system_configurations = sysConfigs.length;

  const extraServiceCategories = [
    ["11110001-0000-4000-8000-000000000006", "DEV_PUSH_PULL", "Tráng Push / Pull tùy biến ISO", "DEVELOPING", "Điều chỉnh thời gian ngâm thuốc theo yêu cầu +/- stop", 6],
    ["11110001-0000-4000-8000-000000000007", "SCAN_NORITSU_4000", "Scan Noritsu HS-1800 (4000px)", "SCANNING", "Quét màu Noritsu độ nét cao xuất JPEG/TIFF", 7],
    ["11110001-0000-4000-8000-000000000008", "SCAN_FRONTIER_SP3000", "Scan Fujifilm Frontier SP-3000", "SCANNING", "Quét ảnh sắc xanh hoài cổ chuẩn Frontier", 8],
    ["11110001-0000-4000-8000-000000000009", "SCAN_DSLR_RAW", "Scan DSLR Macro 16-bit RAW", "SCANNING", "Số hóa âm bản bằng ống kính macro và đèn CRI 98+", 9],
    ["11110001-0000-4000-8000-000000000010", "SCAN_FLEXTIGHT_PRO", "Scan Drum / Flextight X5 Mỹ thuật", "SCANNING", "Quét khổ trung 120 và 4x5 cho triển lãm", 10],
    ["11110001-0000-4000-8000-000000000011", "PRINT_DARKROOM_BW", "Rọi ảnh thủ công buồng tối B&W", "PRINTING", "Rọi ảnh trực tiếp trên giấy bạc Ilford Multigrade", 11],
    ["11110001-0000-4000-8000-000000000012", "PRINT_FINE_ART", "In ảnh Fine Art khổ lớn Giclée", "PRINTING", "In pigment 12 màu trên giấy cotton không axit", 12]
  ];
  sqlChunks.push(...buildBatchInserts(
    "cfg_service_categories",
    ["id", "code", "name", "category_group", "description", "display_order", "is_active", "version"],
    extraServiceCategories.map((c) => [sqlStr(c[0]), sqlStr(c[1]), sqlStr(c[2]), sqlStr(c[3]), sqlStr(c[4]), c[5], "true", 0]),
    "ON CONFLICT (code) DO NOTHING",
    50
  ));
  summaryCounts.cfg_service_categories = 5 + extraServiceCategories.length;

  // 48 extra film stocks -> total 60
  const stockMetaById = [];
  for (const [code, id] of Object.entries(existingStockIdByCode)) {
    stockMetaById.push({ id, code, processType: code.includes("HP5") || code.includes("DELTA") ? "BW" : code.includes("VISION3") ? "ECN2" : code.includes("PROVIA") ? "E6" : "C41", filmFormat: code.includes("120") ? "FMT_120" : "FMT_135" });
  }
  const extraStockRows = [];
  EXTRA_FILM_STOCKS.forEach((s, idx) => {
    const id = existingStockIdByCode[s[0]] || makeUuid("70010000", idx + 1);
    if (!existingStockIdByCode[s[0]]) {
      stockMetaById.push({ id, code: s[0], processType: s[5], filmFormat: s[4] });
    }
    extraStockRows.push([
      sqlStr(id),
      sqlStr(s[0]),
      sqlStr(s[1]),
      sqlStr(s[2]),
      s[3],
      sqlStr(s[4]),
      sqlStr(s[5]),
      sqlStr(s[6].slice(0, 64)),
      sqlStr(s[7].slice(0, 32)),
      sqlJson(s[8]),
      0
    ]);
  });
  sqlChunks.push(...buildBatchInserts(
    "lab_film_stock_catalog",
    ["id", "code", "brand", "name", "iso", "film_format", "process_type", "color_balance", "grain_level", "characteristic_tags", "version"],
    extraStockRows,
    "ON CONFLICT (code) DO NOTHING",
    100
  ));
  summaryCounts.lab_film_stock_catalog = 12 + extraStockRows.length;

  // =========================================================================
  // 2. IAM: USERS (295 bulk + 5 demo = 300), ROLES, ADDRESSES, TOKENS, APPS
  // =========================================================================
  const bulkUserCount = 295;
  const users = [];
  const demoUserList = [
    { id: demoIds.customerUser, role: "CUSTOMER", fullName: "Nguyễn Gia Huy", email: "khachhang@analoghub.vn" },
    { id: demoIds.sellerUser, role: "CUSTOMER", fullName: "Trần Minh Quân", email: "nguoiban@analoghub.vn" },
    { id: demoIds.labOwnerUser, role: "LAB_OWNER", fullName: "Lê Hoàng Nam", email: "labowner@analoghub.vn" },
    { id: demoIds.expertUser, role: "EXPERT", fullName: "Phạm Thanh Tùng", email: "chuyengia@analoghub.vn" },
    { id: demoIds.adminUser, role: "ADMIN", fullName: "Quản trị viên AnalogHub", email: "admin@analoghub.vn" }
  ];

  const userRows = [];
  const userRoleRows = [];
  const addressRows = [];
  const walletRows = [];
  const ntfPrefRows = [];

  const labOwnerUserIds = [demoIds.labOwnerUser];
  const expertUserIds = [demoIds.expertUser];
  const driverUserIds = [];
  const adminUserIds = [demoIds.adminUser];
  const customerUserIds = [demoIds.customerUser, demoIds.sellerUser];

  for (let i = 1; i <= bulkUserCount; i++) {
    const id = makeUuid("70020000", i);
    const pad = String(i).padStart(3, "0");
    const fullName = `${LAST_NAMES[i % LAST_NAMES.length]} ${MIDDLE_NAMES[(i * 3) % MIDDLE_NAMES.length]} ${FIRST_NAMES[(i * 7) % FIRST_NAMES.length]}`;
    const email = `seed.user.${pad}@analoghub.vn`;
    const phone = `+84912${String(100000 + i).slice(0, 6)}`;
    const av = poolAssets.avatars[(i - 1) % poolAssets.avatars.length];
    const status = i > 291 ? "BANNED" : i > 285 ? "SUSPENDED" : "ACTIVE";
    const style = {
      favoriteFormats: i % 3 === 0 ? ["FMT_135", "FMT_120"] : ["FMT_135"],
      favoriteProcesses: i % 4 === 0 ? ["BW", "C41"] : i % 3 === 0 ? ["C41", "ECN2"] : ["C41"],
      preferredColorTones: [pick(["WARM_PASTEL", "CINEMATIC_TUNGSTEN", "FINE_GRAIN_BW", "HIGH_CONTRAST_BW"])],
      favoriteCameras: [pick(CAMERA_MODELS).model],
      shootingLevel: pick(["BEGINNER", "ENTHUSIAST", "COLLECTOR", "LAB_TECHNICIAN"])
    };

    const userObj = { id, fullName, email, phone, status, loc: LOCATIONS[i % LOCATIONS.length] };
    users.push(userObj);

    userRows.push([
      sqlStr(id), sqlStr(email), sqlStr(phone), sqlStr(bcryptHash), sqlStr(fullName),
      sqlStr(av.key), sqlStr(status), "'LOCAL'", sqlJson(style), "NULL", 0
    ]);

    const assignRoles = ["CUSTOMER"];
    if (i <= 55) {
      assignRoles.push("LAB_OWNER");
      labOwnerUserIds.push(id);
    } else if (i <= 90) {
      assignRoles.push("EXPERT");
      expertUserIds.push(id);
    } else if (i <= 120) {
      assignRoles.push("DELIVERY_PARTNER");
      driverUserIds.push(id);
    } else if (i <= 123) {
      assignRoles.push("ADMIN");
      adminUserIds.push(id);
    } else {
      customerUserIds.push(id);
    }

    for (const rCode of assignRoles) {
      const rId = roleIdByCode[rCode];
      if (rId) {
        userRoleRows.push([
          sqlStr(makeUuid("70030000", userRoleRows.length + 1)),
          sqlStr(id),
          sqlStr(rId),
          sqlTs(randInt(1, 90)),
          0
        ]);
      }
    }

    // 1–2 addresses per user (total ~417 bulk + 3 demo = 420)
    const addrCount = i <= 122 ? 2 : 1;
    for (let a = 0; a < addrCount; a++) {
      const loc = LOCATIONS[(i + a * 3) % LOCATIONS.length];
      const street = loc.streets[(i + a) % loc.streets.length];
      const num = 10 + ((i * 7 + a * 19) % 280);
      addressRows.push([
        sqlStr(makeUuid("70040000", addressRows.length + 1)),
        sqlStr(id),
        sqlStr(fullName),
        sqlStr(phone),
        sqlStr(`${num} ${street}, ${loc.district}, ${loc.city}`),
        sqlStr(`W${String((i % 25) + 1).padStart(3, "0")}`),
        sqlStr(loc.districtCode),
        sqlStr(loc.provinceCode),
        (loc.lat + (rnd() - 0.5) * 0.02).toFixed(6),
        (loc.lon + (rnd() - 0.5) * 0.02).toFixed(6),
        a === 0 ? "true" : "false",
        0
      ]);
    }

    // Wallet per bulk user
    const wType = i <= 55 ? "LAB_WALLET" : "USER_WALLET";
    const avail = randInt(500, 25000) * 1000;
    const locked = i % 5 === 0 ? randInt(100, 1500) * 1000 : 0;
    walletRows.push([
      sqlStr(makeUuid("70050000", i)),
      sqlStr(id),
      sqlStr(wType),
      avail.toFixed(2),
      locked.toFixed(2),
      "'VND'",
      0
    ]);

    // Notification preference per bulk user
    ntfPrefRows.push([
      sqlStr(makeUuid("70060000", i)),
      sqlStr(id),
      "true",
      i % 7 === 0 ? "false" : "true",
      "true",
      i % 9 === 0 ? sqlJson(["MARKETING_PROMO"]) : "'[]'::jsonb",
      0
    ]);
  }

  // Also add ntf_preferences for the 5 demo users
  demoUserList.forEach((du, idx) => {
    ntfPrefRows.push([
      sqlStr(makeUuid("70060000", 500 + idx + 1)),
      sqlStr(du.id),
      "true",
      "true",
      "true",
      "'[]'::jsonb",
      0
    ]);
  });

  sqlChunks.push(...buildBatchInserts(
    "iam_users",
    ["id", "email", "phone_number", "password_hash", "full_name", "avatar_key", "account_status", "auth_provider", "style_preferences", "deleted_at", "version"],
    userRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "iam_user_roles",
    ["id", "user_id", "role_id", "granted_at", "version"],
    userRoleRows,
    "ON CONFLICT (user_id, role_id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "iam_user_addresses",
    ["id", "user_id", "recipient_name", "recipient_phone", "full_address", "ward_code", "district_code", "province_code", "latitude", "longitude", "is_default", "version"],
    addressRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "pay_wallets",
    ["id", "owner_user_id", "wallet_type", "available_balance_vnd", "locked_balance_vnd", "currency", "version"],
    walletRows,
    "ON CONFLICT (owner_user_id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "ntf_preferences",
    ["id", "user_id", "in_app_enabled", "email_enabled", "push_enabled", "muted_categories", "version"],
    ntfPrefRows,
    "ON CONFLICT (user_id) DO NOTHING"
  ));

  // Refresh tokens (150 rows)
  const refreshRows = [];
  for (let i = 1; i <= 150; i++) {
    const u = users[(i - 1) % users.length];
    const revoked = i % 5 === 0 ? sqlTs(randInt(1, 10)) : "NULL";
    refreshRows.push([
      sqlStr(makeUuid("70070000", i)),
      sqlStr(u.id),
      sqlStr(makeUuid("70080000", i)),
      sqlStr(sha256Hex(`seed-refresh-token-${i}`)),
      sqlStr(pick(["Chrome 130 · Windows 11", "Safari · iPhone 15 Pro", "Firefox 132 · macOS", "Edge · Windows 11"])),
      sqlTs(-randInt(7, 30)),
      revoked,
      0
    ]);
  }
  sqlChunks.push(...buildBatchInserts(
    "iam_refresh_tokens",
    ["id", "user_id", "token_family_id", "token_hash", "device_info", "expires_at", "revoked_at", "version"],
    refreshRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  // Role applications (120 rows; deduplicated PENDING per (user_id, requested_role))
  const roleAppRows = [];
  const pendingRoleAppKeys = new Set();
  const reqRoles = ["LAB_OWNER", "EXPERT", "DELIVERY_PARTNER"];
  for (let i = 1; i <= 120; i++) {
    const u = users[(120 + i) % users.length];
    const reqRole = reqRoles[i % reqRoles.length];
    let status = i <= 40 ? "PENDING" : i <= 95 ? "APPROVED" : "REJECTED";
    const pendingKey = `${u.id}:${reqRole}`;
    if (status === "PENDING") {
      if (pendingRoleAppKeys.has(pendingKey)) {
        status = "APPROVED";
      } else {
        pendingRoleAppKeys.add(pendingKey);
      }
    }
    const labAsset = poolAssets.labs[i % poolAssets.labs.length];
    const evAsset = poolAssets.evidences[i % poolAssets.evidences.length];
    const payload = {
      businessName: reqRole === "LAB_OWNER" ? `Tiệm Phim ${u.loc.district} #${i}` : undefined,
      experienceYears: randInt(2, 10),
      labPhotoS3Keys: [labAsset.key],
      evidenceDocumentKeys: [evAsset.key],
      idCardImageKeys: [poolAssets.evidences[(i + 3) % poolAssets.evidences.length].key]
    };
    const isReviewed = status !== "PENDING";
    roleAppRows.push([
      sqlStr(makeUuid("70090000", i)),
      sqlStr(u.id),
      sqlStr(reqRole),
      sqlJson(payload),
      sqlStr(status),
      isReviewed ? sqlStr(demoIds.adminUser) : "NULL",
      isReviewed ? sqlStr(status === "APPROVED" ? "Hồ sơ đầy đủ, đạt yêu cầu vận hành." : "Thiếu ảnh xác minh thực tế thiết bị.") : "NULL",
      isReviewed ? sqlTs(randInt(1, 20)) : "NULL",
      sqlTs(randInt(21, 60)),
      0
    ]);
  }
  sqlChunks.push(...buildBatchInserts(
    "iam_role_applications",
    ["id", "user_id", "requested_role", "portfolio_payload", "status", "reviewed_by_admin_id", "review_note", "reviewed_at", "created_at", "version"],
    roleAppRows,
    "ON CONFLICT DO NOTHING"
  ));

  summaryCounts.iam_users = 5 + userRows.length;
  summaryCounts.iam_user_roles = 7 + userRoleRows.length;
  summaryCounts.iam_user_addresses = 3 + addressRows.length;
  summaryCounts.iam_refresh_tokens = refreshRows.length;
  summaryCounts.iam_role_applications = roleAppRows.length;

  // =========================================================================
  // 3. FILMLAB: 95 bulk + 5 demo = 100 labs, members, packages, capacity, analytics
  // =========================================================================
  const labsMeta = demoLabs.map((l) => ({
    id: l.id,
    ownerUserId: demoIds.labOwnerUser,
    slug: l.slug,
    name: l.name,
    bio: l.bio,
    fullAddress: l.fullAddress,
    districtCode: l.districtCode,
    provinceCode: l.provinceCode,
    lat: l.lat,
    lon: l.lon,
    status: "ACTIVE",
    formats: l.formats,
    processes: l.processes,
    scanners: l.scanners,
    minPrice: l.minPrice,
    maxPrice: l.maxPrice,
    turnaround: l.turnaround,
    coverUrl: l.coverUrl,
    rating: l.rating,
    reviews: l.reviews,
    packages: []
  }));

  const labRows = [];
  const labMemberRows = [];
  const labMemberSet = new Set();
  const packageRows = [];
  const capacityRows = [];
  const analyticsRows = [];
  const extraLabsForEs = [];
  const labPackagesByLabId = {};

  // Register demo lab packages for booking compatibility
  const demoPkgMap = {
    [demoIds.lab1]: [
      { id: demoIds.pkg1_1, name: "Tráng & Scan màu 35mm Tiêu chuẩn", fmt: "FMT_135", proc: "C41", res: "STD_2000", price: 60000 },
      { id: demoIds.pkg1_2, name: "Tráng & Scan màu 35mm Độ nét cao", fmt: "FMT_135", proc: "C41", res: "HIGH_4000", price: 90000 },
      { id: demoIds.pkg1_3, name: "Tráng phim điện ảnh ECN-2", fmt: "FMT_135", proc: "ECN2", res: "HIGH_4000", price: 110000 }
    ],
    [demoIds.lab2]: [
      { id: demoIds.pkg2_1, name: "Tráng & Scan ECN-2 Vision3", fmt: "FMT_135", proc: "ECN2", res: "HIGH_4000", price: 105000 },
      { id: demoIds.pkg2_2, name: "Tráng Đen trắng thủ công D-76", fmt: "FMT_135", proc: "BW", res: "HIGH_4000", price: 95000 }
    ],
    [demoIds.lab3]: [
      { id: demoIds.pkg3_1, name: "Tráng & Scan 35mm màu Portra", fmt: "FMT_135", proc: "C41", res: "HIGH_4000", price: 85000 },
      { id: demoIds.pkg3_3, name: "Tráng phim dương bản E-6 Slide", fmt: "FMT_135", proc: "E6", res: "HIGH_4000", price: 185000 }
    ],
    [demoIds.lab4]: [
      { id: demoIds.pkg4_1, name: "Tráng & Scan Frontier SP-3000", fmt: "FMT_135", proc: "C41", res: "STD_2000", price: 55000 }
    ],
    [demoIds.lab5]: [
      { id: demoIds.pkg5_1, name: "Tráng & Scan màu 35mm", fmt: "FMT_135", proc: "C41", res: "STD_2000", price: 60000 }
    ]
  };
  for (const [lid, pkgs] of Object.entries(demoPkgMap)) {
    labPackagesByLabId[lid] = pkgs;
  }

  for (let i = 1; i <= 95; i++) {
    const id = makeUuid("70100000", i);
    const ownerUserId = labOwnerUserIds[1 + ((i - 1) % (labOwnerUserIds.length - 1))];
    const loc = LOCATIONS[i % LOCATIONS.length];
    const street = loc.streets[i % loc.streets.length];
    const num = 12 + ((i * 11) % 240);
    const name = `${LAB_PREFIXES[i % LAB_PREFIXES.length]} ${LAB_SUFFIXES[(i * 3) % LAB_SUFFIXES.length]} #${String(i).padStart(2, "0")}`;
    const slug = `${slugifyVi(name)}-${i}`;
    const status = i > 90 ? "PENDING_APPROVAL" : i > 85 ? "PAUSED" : "ACTIVE";
    const scanners = SCANNER_SETS[i % SCANNER_SETS.length];
    const formats = i % 3 === 0 ? ["FMT_135", "FMT_120", "FMT_SHEET"] : i % 2 === 0 ? ["FMT_135", "FMT_120"] : ["FMT_135"];
    const processes = i % 4 === 0 ? ["C41", "ECN2", "BW", "E6"] : i % 3 === 0 ? ["C41", "ECN2", "BW"] : ["C41", "BW"];
    const turnaround = pick([12, 16, 18, 24, 36]);
    const avgRating = (4.35 + (i % 65) * 0.01).toFixed(2);
    const reviewCount = randInt(8, 180);
    const lat = Number((loc.lat + (rnd() - 0.5) * 0.03).toFixed(6));
    const lon = Number((loc.lon + (rnd() - 0.5) * 0.03).toFixed(6));
    const fullAddress = `${num} ${street}, ${loc.district}, ${loc.city}`;
    const phone = `090${String(4000000 + i).slice(0, 7)}`;
    const bio = `${name} chuyên tráng scan phim ${processes.join(", ")} bằng máy ${scanners.join(" & ")} tại ${loc.district}, ${loc.city}. Hỗ trợ bảo quản phim gốc và trả ảnh qua Kho số AnalogHub.`;
    const hours = { "Thứ 2 – Thứ 6": "08:30 – 20:00", "Thứ 7 – Chủ nhật": "09:00 – 19:00" };
    const coverAsset = poolAssets.labs[(i - 1) % poolAssets.labs.length];

    labRows.push([
      sqlStr(id), sqlStr(ownerUserId), sqlStr(slug), sqlStr(name), sqlStr(bio), sqlStr(phone),
      sqlStr(fullAddress), sqlStr(loc.districtCode), sqlStr(loc.provinceCode),
      lat, lon, sqlJson(hours), sqlStr(status), avgRating, reviewCount, "NULL", 0
    ]);

    // Owner member + 1–2 technician/manager members (total ~220)
    labMemberSet.add(`${id}:${ownerUserId}`);
    labMemberRows.push([sqlStr(makeUuid("70110000", labMemberRows.length + 1)), sqlStr(id), sqlStr(ownerUserId), "'OWNER'", "true", 0]);
    const extraMembers = i <= 25 ? 2 : 1;
    for (let m = 0; m < extraMembers; m++) {
      const staffUser = users[(i * 3 + m * 17) % users.length];
      const mk = `${id}:${staffUser.id}`;
      if (!labMemberSet.has(mk)) {
        labMemberSet.add(mk);
        labMemberRows.push([
          sqlStr(makeUuid("70110000", labMemberRows.length + 1)),
          sqlStr(id),
          sqlStr(staffUser.id),
          sqlStr(m === 0 ? "TECHNICIAN" : "MANAGER"),
          "true",
          0
        ]);
      }
    }

    // 3–4 service packages per lab (~366 bulk + 14 demo = 380)
    const pkgs = [];
    const pkgTemplates = [
      { cat: "DEV_SCAN_C41", name: "Tráng & Scan màu 35mm Tiêu chuẩn", fmt: "FMT_135", proc: "C41", res: "STD_2000", price: 55000 + (i % 4) * 5000, hrs: 12 },
      { cat: "DEV_SCAN_C41", name: "Tráng & Scan màu 35mm Độ nét cao 4000px", fmt: "FMT_135", proc: "C41", res: "HIGH_4000", price: 85000 + (i % 4) * 5000, hrs: 18 },
      { cat: "DEV_SCAN_BW", name: "Tráng Đen trắng thủ công D-76 & Scan", fmt: "FMT_135", proc: "BW", res: "HIGH_4000", price: 90000 + (i % 5) * 5000, hrs: 24 },
      { cat: "DEV_SCAN_ECN2", name: "Tráng phim điện ảnh ECN-2 tẩy Remjet", fmt: "FMT_135", proc: "ECN2", res: "HIGH_4000", price: 110000 + (i % 4) * 5000, hrs: 24 }
    ];
    const pkgLimit = i <= 81 ? 4 : 3;
    let minPrice = 9999999;
    let maxPrice = 0;
    for (let p = 0; p < pkgLimit; p++) {
      const tpl = pkgTemplates[p];
      if (!processes.includes(tpl.proc) && p >= 2) continue;
      const pkgId = makeUuid("70120000", packageRows.length + 1);
      minPrice = Math.min(minPrice, tpl.price);
      maxPrice = Math.max(maxPrice, tpl.price);
      pkgs.push({ id: pkgId, name: tpl.name, fmt: tpl.fmt, proc: tpl.proc, res: tpl.res, price: tpl.price });
      packageRows.push([
        sqlStr(pkgId), sqlStr(id), sqlStr(tpl.cat), sqlStr(tpl.name), sqlStr(tpl.fmt),
        sqlStr(tpl.proc), sqlStr(tpl.res), tpl.price, tpl.hrs, "true", 0
      ]);
    }
    if (pkgs.length === 0) {
      const tpl = pkgTemplates[0];
      const pkgId = makeUuid("70120000", packageRows.length + 1);
      minPrice = tpl.price;
      maxPrice = tpl.price;
      pkgs.push({ id: pkgId, name: tpl.name, fmt: tpl.fmt, proc: tpl.proc, res: tpl.res, price: tpl.price });
      packageRows.push([
        sqlStr(pkgId), sqlStr(id), sqlStr(tpl.cat), sqlStr(tpl.name), sqlStr(tpl.fmt),
        sqlStr(tpl.proc), sqlStr(tpl.res), tpl.price, tpl.hrs, "true", 0
      ]);
    }
    labPackagesByLabId[id] = pkgs;

    // Capacity rules per supported process
    for (const proc of processes) {
      capacityRows.push([
        sqlStr(makeUuid("70130000", capacityRows.length + 1)),
        sqlStr(id),
        sqlStr(proc),
        randInt(25, 60),
        randInt(2, 18),
        turnaround,
        randInt(2, 6),
        status === "ACTIVE" ? "true" : "false",
        0
      ]);
    }

    const labMeta = {
      id, ownerUserId, slug, name, bio, fullAddress,
      districtCode: loc.districtCode, provinceCode: loc.provinceCode,
      lat, lon, status, formats, processes, scanners,
      minPrice, maxPrice, turnaround,
      coverUrl: coverAsset.publicUrl,
      rating: Number(avgRating), reviews: reviewCount, packages: pkgs
    };
    labsMeta.push(labMeta);

    extraLabsForEs.push({
      labId: id,
      slug,
      name,
      bio,
      fullAddress,
      districtCode: loc.districtCode,
      provinceCode: loc.provinceCode,
      location: { lat, lon },
      coverImageUrl: coverAsset.publicUrl,
      status,
      supportedFormats: formats,
      supportedProcesses: processes,
      scannerModels: scanners,
      minPriceVnd: minPrice,
      maxPriceVnd: maxPrice,
      estimatedTurnaroundHours: turnaround,
      isAcceptingOrders: status === "ACTIVE",
      avgRating: Number(avgRating),
      reviewCount
    });
  }

  // Daily analytics: 7 past days × 100 labs = 700 rows
  for (let lIdx = 0; lIdx < labsMeta.length; lIdx++) {
    const lab = labsMeta[lIdx];
    for (let d = 1; d <= 7; d++) {
      const ordRec = randInt(5, 28);
      const ordComp = Math.max(0, ordRec - randInt(0, 4));
      const rolls = ordRec + randInt(2, 12);
      const gross = rolls * randInt(75, 115) * 1000;
      const net = Math.round(gross * 0.95);
      analyticsRows.push([
        sqlStr(makeUuid("70140000", analyticsRows.length + 1)),
        sqlStr(lab.id),
        sqlDate(d),
        ordRec,
        ordComp,
        rolls,
        d % 4 === 0 ? 1 : 0,
        d % 5 === 0 ? 1 : 0,
        gross.toFixed(2),
        net.toFixed(2),
        (lab.turnaround * (0.85 + rnd() * 0.25)).toFixed(2),
        0
      ]);
    }
  }

  sqlChunks.push(...buildBatchInserts(
    "lab_film_labs",
    ["id", "owner_user_id", "slug", "name", "bio", "phone", "full_address", "district_code", "province_code", "latitude", "longitude", "operating_hours", "status", "avg_rating", "review_count", "deleted_at", "version"],
    labRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "lab_members",
    ["id", "lab_id", "user_id", "member_role", "is_active", "version"],
    labMemberRows,
    "ON CONFLICT (lab_id, user_id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "lab_service_packages",
    ["id", "lab_id", "category_code", "name", "film_format", "process_type", "scan_resolution", "unit_price_vnd", "estimated_hours", "is_active", "version"],
    packageRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "lab_capacity_rules",
    ["id", "lab_id", "process_type", "max_daily_rolls", "current_queued_rolls", "base_turnaround_hours", "penalty_hours_per_batch", "is_accepting_orders", "version"],
    capacityRows,
    "ON CONFLICT (lab_id, process_type) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "lab_daily_analytics",
    ["id", "lab_id", "metric_date", "orders_received", "orders_completed", "rolls_processed", "rolls_blank_count", "rolls_sla_breached", "gross_revenue_vnd", "net_revenue_vnd", "avg_turnaround_hours", "version"],
    analyticsRows,
    "ON CONFLICT (lab_id, metric_date) DO NOTHING"
  ));

  summaryCounts.lab_film_labs = labsMeta.length;
  summaryCounts.lab_members = 5 + labMemberRows.length;
  summaryCounts.lab_service_packages = 14 + packageRows.length;
  summaryCounts.lab_capacity_rules = 13 + capacityRows.length;
  summaryCounts.lab_daily_analytics = analyticsRows.length;

  // =========================================================================
  // 4. BOOKING & WORKFLOW: 497 bulk orders + 676 items/rolls + logs + batches + reviews
  // =========================================================================
  const labOrderRows = [];
  const labOrderItemRows = [];
  const wflRollRows = [];
  const wflLogRows = [];
  const wflBatchRows = [];
  const labReviewRows = [];

  const labOrdersMeta = [];
  const completedRollsForArchive = [];
  const paidLabOrders = [];

  const activeLabs = labsMeta.filter((l) => l.status === "ACTIVE");
  for (let i = 1; i <= 497; i++) {
    const orderId = makeUuid("70200000", i);
    const orderCode = `LAB-SEED-${String(i).padStart(4, "0")}`;
    const customerId = customerUserIds[(i - 1) % customerUserIds.length];
    const lab = activeLabs[(i - 1) % activeLabs.length];
    const pkgs = labPackagesByLabId[lab.id] || labPackagesByLabId[demoIds.lab1];

    let status = "COMPLETED";
    if (i > 485) status = "CANCELLED";
    else if (i > 477) status = "DISPUTED";
    else if (i > 467) status = "PENDING_PAYMENT";
    else if (i > 452) status = "RETURNING_NEGATIVE";
    else if (i > 432) status = "IN_DELIVERY_TO_LAB";
    else if (i > 392) status = "PAID_WAITING_FILM";
    else if (i > 342) status = "IN_LAB_PROCESSING";
    else if (i > 292) status = "SCAN_DELIVERED";

    const itemCount = i <= 179 ? 2 : 1; // 179*2 + 318*1 = 676 items (+ 4 demo = 680)
    const fulfillmentIn = i % 2 === 0 ? "PICKUP_DELIVERY" : "SELF_DROP_OFF";
    const fulfillmentOut = i % 3 === 0 ? "RETURN_DELIVERY_NEGATIVE" : i % 2 === 0 ? "SELF_PICKUP_NEGATIVE" : "DIGITAL_ONLY";
    const deliveryFee = fulfillmentIn === "PICKUP_DELIVERY" ? 30000 : 0;
    const daysAgo = status === "COMPLETED" || status === "SCAN_DELIVERED" ? randInt(4, 60) : randInt(0, 3);

    let subtotal = 0;
    const orderItemsTemp = [];
    for (let k = 0; k < itemCount; k++) {
      const pkg = pkgs[(i + k) % pkgs.length];
      const stock = stockMetaById[(i + k * 5) % stockMetaById.length];
      const itemId = makeUuid("70210000", labOrderItemRows.length + 1);
      const rollId = makeUuid("70220000", wflRollRows.length + 1);
      const pushPull = (i + k) % 7 === 0 ? 1 : 0;
      subtotal += pkg.price;

      labOrderItemRows.push([
        sqlStr(itemId), sqlStr(orderId), sqlStr(pkg.id), sqlStr(stock.id),
        sqlStr(pkg.name), sqlStr(pkg.fmt), sqlStr(pkg.proc), sqlStr(pkg.res),
        1, pkg.price.toFixed(2), pushPull,
        pushPull > 0 ? "'Nhờ tráng Push +1 stop, ưu tiên giữ chi tiết vùng tối'" : "NULL"
      ]);

      let rollStatus = "COMPLETED";
      if (status === "CANCELLED") rollStatus = "CANCELLED";
      else if (status === "PENDING_PAYMENT" || status === "PAID_WAITING_FILM" || status === "IN_DELIVERY_TO_LAB") rollStatus = "AWAITING_CHECKIN";
      else if (status === "IN_LAB_PROCESSING") rollStatus = pick(["CHECKED_IN", "DEVELOPING", "WASHING_DRYING", "SCANNING", "POST_PROCESSING_QC"]);
      else if (status === "RETURNING_NEGATIVE") rollStatus = "NEGATIVE_RETURNED";
      else if (status === "DISPUTED") rollStatus = "COMPLETED";

      const isCheckedIn = !["AWAITING_CHECKIN", "CANCELLED"].includes(rollStatus);
      const isDone = ["COMPLETED", "NEGATIVE_RETURNED"].includes(rollStatus);
      const rollCode = `AH-SEED-ROLL-${String(wflRollRows.length + 1).padStart(4, "0")}`;

      wflRollRows.push([
        sqlStr(rollId), sqlStr(orderId), sqlStr(itemId), sqlStr(lab.id), sqlStr(customerId),
        sqlStr(rollCode), sqlStr(sha256Hex(`qr-${rollCode}`)),
        sqlStr(pkg.fmt), sqlStr(pkg.proc), sqlStr(pkg.res), pushPull, sqlStr(rollStatus),
        "false",
        isCheckedIn ? sqlTs(daysAgo, 4) : "NULL",
        sqlTs(daysAgo - 1),
        "false",
        isDone ? sqlTs(Math.max(0, daysAgo - 1)) : "NULL",
        sqlTs(daysAgo)
      ]);

      // Status transition logs (total ~950)
      if (rollStatus !== "AWAITING_CHECKIN") {
        wflLogRows.push([
          sqlStr(makeUuid("70230000", wflLogRows.length + 1)),
          sqlStr(rollId), sqlStr(lab.id), "'AWAITING_CHECKIN'", "'CHECKED_IN'",
          sqlStr(lab.ownerUserId), "'Lab đã nhận cuộn phim và dán mã QR'", sqlTs(daysAgo, 4)
        ]);
      }
      if (isDone && wflLogRows.length < 950) {
        wflLogRows.push([
          sqlStr(makeUuid("70230000", wflLogRows.length + 1)),
          sqlStr(rollId), sqlStr(lab.id), "'SCANNING'", sqlStr(rollStatus),
          sqlStr(lab.ownerUserId), "'Hoàn tất scan và tải ảnh lên kho số'", sqlTs(Math.max(0, daysAgo - 1))
        ]);
      }

      if (isDone && wflBatchRows.length < 350) {
        wflBatchRows.push([
          sqlStr(makeUuid("70240000", wflBatchRows.length + 1)),
          sqlStr(rollId), sqlStr(lab.id), "'COMPLETED'", 5, 5,
          sqlStr(`private/tenants/${lab.id}/orders/${orderId}/rolls/${rollId}/frames`),
          sqlTs(Math.max(0, daysAgo - 1)), sqlTs(daysAgo), 0
        ]);
      }

      if (isDone) {
        completedRollsForArchive.push({
          rollId, orderId, labId: lab.id, customerId,
          stockId: stock.id, processType: pkg.proc, scanner: lab.scanners[0], daysAgo
        });
      }

      orderItemsTemp.push({ itemId, rollId });
    }

    const totalAmount = subtotal + deliveryFee;
    labOrderRows.push([
      sqlStr(orderId), sqlStr(orderCode), sqlStr(customerId), sqlStr(lab.id), sqlStr(status),
      sqlStr(fulfillmentIn), sqlStr(fulfillmentOut), "'HOLD_30_DAYS'",
      itemCount, subtotal.toFixed(2), deliveryFee.toFixed(2), "0.00", totalAmount.toFixed(2),
      sqlTs(daysAgo - 1), status === "PENDING_PAYMENT" ? sqlTs(-1) : "NULL", sqlTs(daysAgo), 0
    ]);

    const orderMeta = { id: orderId, code: orderCode, customerId, labId: lab.id, labOwnerId: lab.ownerUserId, status, totalAmount, daysAgo, fulfillmentIn, fulfillmentOut };
    labOrdersMeta.push(orderMeta);

    if (!["PENDING_PAYMENT", "CANCELLED"].includes(status)) {
      paidLabOrders.push(orderMeta);
    }
    if (status === "COMPLETED" && labReviewRows.length < 259) {
      labReviewRows.push([
        sqlStr(makeUuid("70250000", labReviewRows.length + 1)),
        sqlStr(lab.id), sqlStr(customerId), sqlStr(orderId),
        randInt(4, 5), sqlStr(pick(LAB_REVIEW_COMMENTS)), "'PUBLISHED'",
        sqlTs(Math.max(0, daysAgo - 1)), 0
      ]);
    }
  }

  sqlChunks.push(...buildBatchInserts(
    "bkg_lab_orders",
    ["id", "order_code", "customer_id", "lab_id", "status", "fulfillment_in", "fulfillment_out", "negative_handling_policy", "total_rolls", "subtotal_vnd", "delivery_fee_vnd", "discount_vnd", "total_amount_vnd", "estimated_completion_at", "payment_expires_at", "created_at", "version"],
    labOrderRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "bkg_lab_order_items",
    ["id", "order_id", "service_package_id", "film_stock_id", "package_name_snapshot", "film_format", "process_type", "scan_resolution", "roll_quantity", "unit_price_snapshot_vnd", "push_pull_stops", "special_instructions"],
    labOrderItemRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "wfl_film_rolls",
    ["id", "order_id", "order_item_id", "lab_id", "customer_id", "roll_code", "qr_checkin_token_hash", "film_format", "process_type", "scan_resolution", "push_pull_stops", "status", "is_blank_roll", "checked_in_at", "sla_deadline_at", "sla_breach_notified", "completed_at", "created_at"],
    wflRollRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "wfl_film_roll_status_logs",
    ["id", "film_roll_id", "lab_id", "from_status", "to_status", "changed_by_user_id", "note", "created_at"],
    wflLogRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "wfl_scan_upload_batches",
    ["id", "film_roll_id", "lab_id", "status", "expected_frame_count", "uploaded_frame_count", "s3_prefix", "confirmed_at", "created_at", "version"],
    wflBatchRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "lab_reviews",
    ["id", "lab_id", "customer_id", "order_id", "rating", "comment", "moderation_status", "created_at", "version"],
    labReviewRows,
    "ON CONFLICT (order_id) DO NOTHING"
  ));

  summaryCounts.bkg_lab_orders = 3 + labOrderRows.length;
  summaryCounts.bkg_lab_order_items = 4 + labOrderItemRows.length;
  summaryCounts.wfl_film_rolls = 4 + wflRollRows.length;
  summaryCounts.wfl_film_roll_status_logs = wflLogRows.length;
  summaryCounts.wfl_scan_upload_batches = wflBatchRows.length;
  summaryCounts.lab_reviews = 1 + labReviewRows.length;

  // =========================================================================
  // 5. DIGITAL ARCHIVE: 198 albums, 218 rolls, 990 frames (with real pool JPEGs!)
  // =========================================================================
  const albumRows = [];
  const albumIdsByUser = {};
  for (let i = 1; i <= 198; i++) {
    const albumId = makeUuid("70300000", i);
    const ownerId = customerUserIds[(i - 1) % customerUserIds.length];
    const loc = LOCATIONS[i % LOCATIONS.length];
    const visibility = i % 3 === 0 ? "PUBLIC_COMMUNITY" : i % 5 === 0 ? "UNLISTED_LINK" : "PRIVATE";
    albumRows.push([
      sqlStr(albumId), sqlStr(ownerId),
      sqlStr(`Ký ức ${loc.city} · Cuộn #${i}`),
      sqlStr(`Album lưu trữ ảnh phim chụp quanh ${loc.district}, ${loc.city}.`),
      sqlStr(visibility), sqlTs(randInt(3, 55)), 0
    ]);
    if (!albumIdsByUser[ownerId]) albumIdsByUser[ownerId] = [];
    albumIdsByUser[ownerId].push(albumId);
  }

  const arcRollRows = [];
  const arcFrameRows = [];
  const archiveFramesMeta = [];
  const rollTitles = ["Sáng sớm hồ sương", "Phố đêm sau mưa", "Chiều nắng biển", "Chuyến đi cuối thu", "Góc cà phê cũ", "Chân dung bạn bè"];
  const qcStatuses = ["GOOD", "GOOD", "GOOD", "GOOD", "LIGHT_LEAK", "UNDEREXPOSED", "DUST_SCRATCH"];

  const targetBulkRolls = Math.min(218, completedRollsForArchive.length);
  for (let i = 0; i < targetBulkRolls; i++) {
    const src = completedRollsForArchive[i];
    const arcRollId = makeUuid("70310000", i + 1);
    const userAlbums = albumIdsByUser[src.customerId];
    const albumId = userAlbums ? userAlbums[i % userAlbums.length] : null;
    const cam = CAMERA_MODELS[i % CAMERA_MODELS.length];
    const contactAsset = poolAssets.contactSheets[i % poolAssets.contactSheets.length];

    // 990 frames total across 218 rolls: first 118 rolls get 5 frames, next 100 get 4 (118*5 + 100*4 = 990)
    const framesInRoll = i < 118 ? 5 : 4;
    let totalBytes = 0;

    for (let f = 1; f <= framesInRoll; f++) {
      const frameId = makeUuid("70320000", arcFrameRows.length + 1);
      const triplet = poolAssets.frames[(i * 3 + f - 1) % poolAssets.frames.length];
      totalBytes += triplet.sizeBytes;
      const qcStatus = qcStatuses[(i + f) % qcStatuses.length];
      const qcScore = qcStatus === "GOOD" ? (84 + ((i + f) % 15)) : (56 + ((i + f) % 18));
      const isFav = f === 1 || (i % 4 === 0 && f === 2);

      arcFrameRows.push([
        sqlStr(frameId), sqlStr(arcRollId), sqlStr(src.customerId), f,
        sqlStr(triplet.origKey), sqlStr(triplet.webKey), sqlStr(triplet.thumbKey),
        1200, 800, triplet.sizeBytes, sqlStr(triplet.sha256),
        sqlStr(qcStatus), qcScore.toFixed(2),
        sqlJson({ aperture: pick(["f/2", "f/2.8", "f/4", "f/5.6"]), shutterSpeed: pick(["1/125s", "1/250s", "1/500s", "1/60s"]), notes: `Khung hình #${f} · ${cam.model}` }),
        isFav ? "true" : "false",
        sqlTs(src.daysAgo), 0
      ]);

      archiveFramesMeta.push({
        frameId, rollId: arcRollId, labId: src.labId, ownerId: src.customerId,
        frameNumber: f, qcStatus, qcScore, webKey: triplet.webKey
      });
    }

    arcRollRows.push([
      sqlStr(arcRollId), sqlStr(src.customerId), albumId ? sqlStr(albumId) : "NULL",
      sqlStr(src.rollId), sqlStr(src.orderId), sqlStr(src.labId), sqlStr(src.stockId),
      sqlStr(`${rollTitles[i % rollTitles.length]} #${i + 1}`),
      sqlStr(cam.model), sqlStr("50mm f/1.4"),
      pick([100, 200, 400, 800]), sqlDate(src.daysAgo + 2), sqlStr(src.processType),
      sqlStr(src.scanner), sqlStr(contactAsset.key),
      framesInRoll, totalBytes, sqlTs(-25), sqlTs(src.daysAgo), 0
    ]);
  }

  sqlChunks.push(...buildBatchInserts(
    "arc_albums",
    ["id", "owner_user_id", "title", "description", "visibility", "created_at", "version"],
    albumRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "arc_rolls",
    ["id", "owner_user_id", "album_id", "source_film_roll_id", "source_order_id", "source_lab_id", "film_stock_id", "roll_title", "camera_model", "lens_model", "shot_iso", "shot_date", "process_type", "scan_scanner_model", "contact_sheet_s3_key", "frame_count", "total_size_bytes", "raw_expires_at", "created_at", "version"],
    arcRollRows,
    "ON CONFLICT (source_film_roll_id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "arc_frames",
    ["id", "archive_roll_id", "owner_user_id", "frame_number", "s3_key_original", "s3_key_web", "s3_key_thumb", "width_px", "height_px", "size_bytes", "sha256_checksum", "qc_status", "qc_overall_score", "exif_metadata", "is_favorite", "created_at", "version"],
    arcFrameRows,
    "ON CONFLICT (archive_roll_id, frame_number) DO NOTHING"
  ));

  summaryCounts.arc_albums = 2 + albumRows.length;
  summaryCounts.arc_rolls = 2 + arcRollRows.length;
  summaryCounts.arc_frames = 10 + arcFrameRows.length;

  // =========================================================================
  // 6. MARKETPLACE: 441 listings + 939 images + 318 offers + 248 orders + 159 reviews
  // =========================================================================
  const mktListingRows = [];
  const mktImageRows = [];
  const mktOfferRows = [];
  const mktOrderRows = [];
  const mktOrderItemRows = [];
  const mktReviewRows = [];

  const listingsMeta = [...demoListings];
  const extraListingsForEs = [];

  const condGrades = ["MINT", "NEAR_MINT", "EXCELLENT", "USER_GOOD", "FOR_PARTS"];
  const mktPoolByCat = {
    CAMERA_BODY: poolAssets.mkt.slice(0, 10),
    LENS: poolAssets.mkt.slice(10, 17),
    FILM_ROLL: poolAssets.mkt.slice(17, 22),
    FLASH_ACCESSORY: poolAssets.mkt.slice(22, 26),
    DARKROOM_GEAR: poolAssets.mkt.slice(26, 30)
  };

  for (let i = 1; i <= 441; i++) {
    const id = makeUuid("70400000", i);
    const sellerId = customerUserIds[(i * 3) % customerUserIds.length];
    const loc = LOCATIONS[i % LOCATIONS.length];

    let category = "CAMERA_BODY";
    let itemSpec;
    if (i % 10 === 0) {
      category = "DARKROOM_GEAR";
      itemSpec = DARKROOM_ITEMS[i % DARKROOM_ITEMS.length];
    } else if (i % 7 === 0) {
      category = "FLASH_ACCESSORY";
      itemSpec = FLASH_ACCESSORIES[i % FLASH_ACCESSORIES.length];
    } else if (i % 5 === 0) {
      category = "FILM_ROLL";
      itemSpec = FILM_PACKS[i % FILM_PACKS.length];
    } else if (i % 3 === 0) {
      category = "LENS";
      itemSpec = LENS_MODELS[i % LENS_MODELS.length];
    } else {
      itemSpec = CAMERA_MODELS[i % CAMERA_MODELS.length];
    }

    const cond = condGrades[i % condGrades.length];
    const priceMult = cond === "MINT" ? 1.15 : cond === "NEAR_MINT" ? 1.0 : cond === "EXCELLENT" ? 0.9 : cond === "USER_GOOD" ? 0.78 : 0.45;
    const priceVnd = Math.round((itemSpec.price * priceMult) / 50000) * 50000;
    const title = `${itemSpec.brand} ${itemSpec.model} (${cond.replace("_", " ")}) #${String(i).padStart(3, "0")}`;
    const slug = `${slugifyVi(itemSpec.brand + "-" + itemSpec.model)}-${i}`;
    const description = `${title} đang bảo quản kỹ tại ${loc.district}, ${loc.city}. Đã kiểm tra cơ tốc, đo sáng và thấu kính sạch sẽ. Hỗ trợ giao dịch bảo vệ 72h trên AnalogHub.`;
    const allowPriceOffer = i % 5 !== 0;
    const allowSwap = i % 3 === 0;
    const swapItems = allowSwap ? "Nhận giao lưu máy rangefinder hoặc ống kính 35mm tương đương" : null;
    const status = i > 435 ? "EXPIRED" : i > 425 ? "DRAFT" : i > 410 ? "RESERVED" : i > 350 ? "SOLD" : "PUBLISHED";
    const specs = {
      conditionNote: cond,
      opticsCondition: "Kính trong sạch, không mốc rễ",
      lightSealCondition: "Mút chắn sáng đã kiểm tra kín sáng",
      mountType: itemSpec.mount || "Tiêu chuẩn"
    };

    mktListingRows.push([
      sqlStr(id), sqlStr(sellerId), sqlStr(slug), sqlStr(title), sqlStr(description),
      sqlStr(category), sqlStr(itemSpec.brand), sqlStr(itemSpec.model), sqlStr(cond),
      sqlJson(specs), priceVnd, allowPriceOffer ? "true" : "false", allowSwap ? "true" : "false",
      sqlStr(swapItems), sqlStr(loc.provinceCode), sqlStr(loc.districtCode),
      sqlStr(status), sqlTs(-30), "NULL", sqlTs(randInt(1, 45)), 0
    ]);

    // 2–3 images per listing (total 939 bulk: first 57 get 3 images, remaining 384 get 2 => 57*3 + 384*2 = 939)
    const imgCount = i <= 57 ? 3 : 2;
    const catPool = mktPoolByCat[category];
    let firstUrl = null;
    for (let im = 0; im < imgCount; im++) {
      const asset = catPool[(i + im) % catPool.length];
      if (im === 0) firstUrl = asset.publicUrl;
      mktImageRows.push([
        sqlStr(makeUuid("70410000", mktImageRows.length + 1)),
        sqlStr(id),
        sqlStr(asset.key),
        im
      ]);
    }

    const lMeta = { id, sellerId, slug, title, description, category, brand: itemSpec.brand, modelName: itemSpec.model, conditionGrade: cond, priceVnd, allowPriceOffer, allowSwap, preferredSwapItems: swapItems, provinceCode: loc.provinceCode, districtCode: loc.districtCode, status, thumbUrl: firstUrl };
    listingsMeta.push(lMeta);

    extraListingsForEs.push({
      listingId: id,
      sellerUserId: sellerId,
      slug,
      title,
      description,
      category,
      brand: itemSpec.brand,
      modelName: itemSpec.model,
      conditionGrade: cond,
      priceVnd,
      allowPriceOffer,
      allowSwap,
      preferredSwapItems: swapItems,
      thumbnailUrl: firstUrl,
      provinceCode: loc.provinceCode,
      districtCode: loc.districtCode,
      status,
      createdAt: new Date(Date.now() - i * 1800 * 1000).toISOString()
    });
  }

  // Offers (318 bulk + 2 demo = 320; strictly OfferStatus enum!)
  const offerStatuses = ["PENDING", "ACCEPTED", "REJECTED", "COUNTERED", "EXPIRED", "CANCELLED"];
  const acceptedOffers = [];
  for (let i = 1; i <= 318; i++) {
    const offerId = makeUuid("70420000", i);
    const listing = listingsMeta[9 + (i % (listingsMeta.length - 9))];
    let buyerId = customerUserIds[(i * 7 + 5) % customerUserIds.length];
    if (buyerId === listing.sellerId) {
      buyerId = customerUserIds[(i * 7 + 6) % customerUserIds.length];
    }
    const status = i <= 80 ? "ACCEPTED" : offerStatuses[i % offerStatuses.length];
    const offerType = listing.allowSwap && i % 4 === 0 ? "SWAP_WITH_CASH" : "PRICE";
    const offeredPrice = Math.round((listing.priceVnd * (0.85 + (i % 10) * 0.01)) / 50000) * 50000;

    mktOfferRows.push([
      sqlStr(offerId), sqlStr(listing.id), sqlStr(buyerId), sqlStr(listing.sellerId),
      sqlStr(offerType), offeredPrice, "NULL",
      offerType === "SWAP_WITH_CASH" ? "'Đề nghị đổi máy kèm bù tiền hợp lý'" : "NULL",
      offerType === "SWAP_WITH_CASH" ? 1500000 : "NULL",
      sqlStr(status), sqlTs(-2), sqlTs(randInt(1, 30)), 0
    ]);
    if (status === "ACCEPTED") {
      acceptedOffers.push({ offerId, listing, buyerId, offeredPrice });
    }
  }

  // Marketplace orders (248 bulk + 2 demo = 250)
  const paidMktOrders = [];
  for (let i = 1; i <= 248; i++) {
    const orderId = makeUuid("70430000", i);
    const orderCode = `MKT-SEED-${String(i).padStart(4, "0")}`;
    const acc = i <= acceptedOffers.length ? acceptedOffers[i - 1] : null;
    const listing = acc ? acc.listing : listingsMeta[9 + ((i * 2) % (listingsMeta.length - 9))];
    let buyerId = acc ? acc.buyerId : customerUserIds[(i * 11 + 3) % customerUserIds.length];
    if (buyerId === listing.sellerId) {
      buyerId = customerUserIds[(i * 11 + 4) % customerUserIds.length];
    }
    const itemTotal = acc ? acc.offeredPrice : listing.priceVnd;
    const shipFee = 35000;
    const totalPayable = itemTotal + shipFee;
    const status = i <= 170 ? "COMPLETED" : i <= 195 ? "DELIVERED_INSPECTING" : i <= 215 ? "SHIPPED" : i <= 230 ? "ESCROW_HELD_AWAITING_SHIP" : i <= 238 ? "PENDING_PAYMENT" : i <= 243 ? "DISPUTED" : "CANCELLED";
    const daysAgo = status === "COMPLETED" ? randInt(5, 45) : randInt(0, 4);

    mktOrderRows.push([
      sqlStr(orderId), sqlStr(orderCode), sqlStr(buyerId), sqlStr(listing.sellerId),
      acc ? sqlStr(acc.offerId) : "NULL",
      "'STANDARD_PURCHASE'", itemTotal.toFixed(2), shipFee.toFixed(2), totalPayable.toFixed(2),
      sqlStr(status), sqlTs(daysAgo - 3), sqlTs(daysAgo), 0
    ]);

    mktOrderItemRows.push([
      sqlStr(makeUuid("70440000", i)),
      sqlStr(orderId), sqlStr(listing.id), sqlStr(listing.title), itemTotal.toFixed(2)
    ]);

    const orderMeta = { id: orderId, code: orderCode, buyerId, sellerId: listing.sellerId, status, totalPayable, daysAgo, listingId: listing.id };
    if (!["PENDING_PAYMENT", "CANCELLED"].includes(status)) {
      paidMktOrders.push(orderMeta);
    }
    if (status === "COMPLETED" && mktReviewRows.length < 159) {
      mktReviewRows.push([
        sqlStr(makeUuid("70450000", mktReviewRows.length + 1)),
        sqlStr(orderId), sqlStr(buyerId), sqlStr(listing.sellerId),
        randInt(4, 5), "true", sqlStr(pick(MKT_REVIEW_COMMENTS)), sqlTs(Math.max(0, daysAgo - 2)), 0
      ]);
    }
  }

  sqlChunks.push(...buildBatchInserts(
    "mkt_listings",
    ["id", "seller_user_id", "slug", "title", "description", "category", "brand", "model_name", "condition_grade", "technical_specs", "price_vnd", "allow_price_offer", "allow_swap", "preferred_swap_items", "province_code", "district_code", "status", "expires_at", "deleted_at", "created_at", "version"],
    mktListingRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "mkt_listing_images",
    ["id", "listing_id", "s3_key", "sort_order"],
    mktImageRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "mkt_offers",
    ["id", "listing_id", "buyer_user_id", "seller_user_id", "offer_type", "offered_price_vnd", "swap_offered_listing_id", "swap_item_description", "cash_topup_vnd", "status", "expires_at", "created_at", "version"],
    mktOfferRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "mkt_orders",
    ["id", "order_code", "buyer_user_id", "seller_user_id", "accepted_offer_id", "order_type", "item_total_vnd", "shipping_fee_vnd", "total_payable_vnd", "status", "inspection_deadline_at", "created_at", "version"],
    mktOrderRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "mkt_order_items",
    ["id", "market_order_id", "listing_id", "title_snapshot", "agreed_price_vnd"],
    mktOrderItemRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "mkt_seller_reviews",
    ["id", "market_order_id", "reviewer_user_id", "seller_user_id", "rating", "item_as_described", "comment", "created_at", "version"],
    mktReviewRows,
    "ON CONFLICT (market_order_id) DO NOTHING"
  ));

  summaryCounts.mkt_listings = 9 + mktListingRows.length;
  summaryCounts.mkt_listing_images = 11 + mktImageRows.length;
  summaryCounts.mkt_offers = 2 + mktOfferRows.length;
  summaryCounts.mkt_orders = 2 + mktOrderRows.length;
  summaryCounts.mkt_order_items = 2 + mktOrderItemRows.length;
  summaryCounts.mkt_seller_reviews = 1 + mktReviewRows.length;

  // =========================================================================
  // 7. PAYMENT: txns, escrow holds, ledger entries, refunds, payouts, webhooks
  // =========================================================================
  const txnRows = [];
  const escrowRows = [];
  const ledgerRows = [];
  const refundRows = [];
  const payoutRows = [];
  const payWebhookRows = [];
  const escrowMeta = [];

  const combinedPaidOrders = [
    ...paidLabOrders.map((o) => ({ refType: "LAB_ORDER", refId: o.id, payerId: o.customerId, payeeId: o.labOwnerId, amount: o.totalAmount, status: o.status, daysAgo: o.daysAgo })),
    ...paidMktOrders.map((o) => ({ refType: "MARKETPLACE_ORDER", refId: o.id, payerId: o.buyerId, payeeId: o.sellerId, amount: o.totalPayable, status: o.status, daysAgo: o.daysAgo }))
  ];

  // 647 transactions total
  for (let i = 1; i <= 647; i++) {
    const txnId = makeUuid("70500000", i);
    const txnCode = `TXN-SEED-${String(i).padStart(4, "0")}`;
    const src = i <= combinedPaidOrders.length ? combinedPaidOrders[i - 1] : null;
    const purpose = src ? src.refType : "WORKSHOP_TICKET";
    const refId = src ? src.refId : makeUuid("70630000", ((i - 1) % 107) + 1);
    const payerId = src ? src.payerId : customerUserIds[i % customerUserIds.length];
    const amount = src ? src.amount : 250000;
    const gw = i % 2 === 0 ? "VNPAY" : "INTERNAL_WALLET";
    const daysAgo = src ? src.daysAgo : randInt(1, 30);

    txnRows.push([
      sqlStr(txnId), sqlStr(txnCode), sqlStr(payerId), sqlStr(purpose), sqlStr(refId),
      sqlStr(gw), sqlStr(`${gw === "VNPAY" ? "VNP" : "INT"}${10000000 + i}`),
      amount.toFixed(2), "'SUCCEEDED'", sqlTs(daysAgo - 1), sqlTs(daysAgo), sqlTs(daysAgo), 0
    ]);

    if (src && escrowRows.length < 448) {
      const escrowId = makeUuid("70510000", escrowRows.length + 1);
      const fee = Math.round(amount * 0.05);
      const net = amount - fee;
      const escStatus = src.status === "COMPLETED" ? "RELEASED_TO_PAYEE" : src.status === "DISPUTED" ? "FROZEN_BY_DISPUTE" : "HELD";
      escrowRows.push([
        sqlStr(escrowId), sqlStr(txnId), sqlStr(src.refType), sqlStr(src.refId),
        sqlStr(src.payerId), sqlStr(src.payeeId),
        amount.toFixed(2), "0.00", fee.toFixed(2), net.toFixed(2),
        sqlStr(escStatus), sqlTs(daysAgo - 3),
        escStatus === "RELEASED_TO_PAYEE" ? sqlTs(Math.max(0, daysAgo - 2)) : "NULL",
        sqlTs(daysAgo), 0
      ]);
      escrowMeta.push({ escrowId, refType: src.refType, refId: src.refId, amount, status: escStatus, daysAgo });
    }

    // Ledger entries (target 947 bulk + 3 demo = 950)
    const walletIndex = ((i - 1) % bulkUserCount) + 1;
    const walletId = makeUuid("70050000", walletIndex);
    if (ledgerRows.length < 947) {
      ledgerRows.push([
        sqlStr(makeUuid("70520000", ledgerRows.length + 1)),
        sqlStr(makeUuid("70530000", i)),
        sqlStr(walletId), sqlStr(txnId),
        "'DEBIT'", "'ESCROW_IN'", amount.toFixed(2), "2500000.00",
        sqlStr(purpose), sqlStr(refId), sqlTs(daysAgo)
      ]);
    }
    if (src && src.status === "COMPLETED" && ledgerRows.length < 947) {
      ledgerRows.push([
        sqlStr(makeUuid("70520000", ledgerRows.length + 1)),
        sqlStr(makeUuid("70530000", i)),
        sqlStr(walletId), sqlStr(txnId),
        "'CREDIT'", "'ESCROW_RELEASE'", Math.max(1000, Math.round(amount * 0.95)).toFixed(2), "4500000.00",
        sqlStr(purpose), sqlStr(refId), sqlTs(Math.max(0, daysAgo - 1))
      ]);
    }
  }

  for (let i = 1; i <= 110; i++) {
    const esc = escrowMeta[(i - 1) % escrowMeta.length];
    const rStatus = i <= 70 ? "PROCESSED" : i <= 95 ? "PENDING" : "REJECTED";
    refundRows.push([
      sqlStr(makeUuid("70540000", i)),
      sqlStr(esc.escrowId),
      sqlStr(pick(["Cuộn phim trắng không có hình ảnh", "Hoàn tiền một phần phí scan", "Hủy đơn trước khi tiếp nhận phim", "Hoàn tiền chênh lệch giao dịch C2C"])),
      Math.max(20000, Math.round(esc.amount * 0.4)).toFixed(2),
      sqlStr(rStatus),
      rStatus === "PROCESSED" ? sqlTs(randInt(1, 15)) : "NULL",
      sqlTs(randInt(2, 25)),
      0
    ]);
  }

  for (let i = 1; i <= 120; i++) {
    const uIdx = ((i - 1) % 55) + 1;
    const walletId = makeUuid("70050000", uIdx);
    const reqUserId = makeUuid("70020000", uIdx);
    const pStatus = i <= 85 ? "COMPLETED" : i <= 105 ? "PENDING_APPROVAL" : i <= 115 ? "PROCESSING" : "REJECTED";
    payoutRows.push([
      sqlStr(makeUuid("70550000", i)),
      sqlStr(walletId),
      sqlStr(reqUserId),
      (randInt(5, 45) * 100000).toFixed(2),
      sqlStr(pick(["VCB", "TCB", "MB", "ACB", "TPB"])),
      sqlStr(`1900${String(10000000 + i)}`),
      sqlStr(users[uIdx - 1].fullName.toUpperCase()),
      sqlStr(pStatus),
      pStatus === "COMPLETED" ? sqlStr(`FT26${String(100000 + i)}`) : "NULL",
      pStatus === "COMPLETED" ? sqlTs(randInt(1, 15)) : "NULL",
      sqlTs(randInt(2, 30)),
      0
    ]);
  }

  for (let i = 1; i <= 150; i++) {
    payWebhookRows.push([
      sqlStr(makeUuid("70560000", i)),
      "'VNPAY'",
      sqlStr(`vnpay-ipn-seed-${String(i).padStart(4, "0")}`),
      sqlJson({ vnp_TxnRef: `TXN-SEED-${String(i).padStart(4, "0")}`, vnp_ResponseCode: "00", vnp_Amount: 15000000 }),
      "true",
      "'PROCESSED'",
      "NULL",
      sqlTs(randInt(1, 45))
    ]);
  }

  sqlChunks.push(...buildBatchInserts(
    "pay_transactions",
    ["id", "txn_code", "payer_user_id", "payment_purpose", "reference_id", "gateway_provider", "gateway_txn_no", "amount_vnd", "status", "expires_at", "paid_at", "created_at", "version"],
    txnRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "pay_escrow_holds",
    ["id", "payment_txn_id", "reference_type", "reference_id", "payer_user_id", "payee_user_id", "gross_amount_vnd", "refunded_amount_vnd", "commission_fee_vnd", "net_payout_amount_vnd", "status", "auto_release_at", "settled_at", "created_at", "version"],
    escrowRows,
    "ON CONFLICT (reference_id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "pay_wallet_ledger_entries",
    ["id", "journal_group_id", "wallet_id", "payment_txn_id", "entry_direction", "entry_type", "amount_vnd", "balance_after_vnd", "reference_type", "reference_id", "created_at"],
    ledgerRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "pay_refund_requests",
    ["id", "escrow_id", "refund_reason", "refund_amount_vnd", "status", "processed_at", "created_at", "version"],
    refundRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "pay_payout_requests",
    ["id", "wallet_id", "requester_user_id", "amount_vnd", "bank_code", "bank_account_no", "bank_account_name", "status", "bank_transfer_ref", "completed_at", "created_at", "version"],
    payoutRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "pay_webhook_logs",
    ["id", "provider", "event_idempotency_key", "raw_payload", "signature_valid", "processing_status", "error_message", "received_at"],
    payWebhookRows,
    "ON CONFLICT (event_idempotency_key) DO NOTHING"
  ));

  summaryCounts.pay_wallets = 7 + walletRows.length;
  summaryCounts.pay_transactions = 3 + txnRows.length;
  summaryCounts.pay_escrow_holds = 2 + escrowRows.length;
  summaryCounts.pay_wallet_ledger_entries = 3 + ledgerRows.length;
  summaryCounts.pay_refund_requests = refundRows.length;
  summaryCounts.pay_payout_requests = payoutRows.length;
  summaryCounts.pay_webhook_logs = payWebhookRows.length;

  // =========================================================================
  // 8. DELIVERY: 350 tasks (with POD images!), 850 tracking logs, 150 webhooks
  // =========================================================================
  const dlvTaskRows = [];
  const dlvLogRows = [];
  const dlvWebhookRows = [];

  for (let i = 1; i <= 350; i++) {
    const taskId = makeUuid("70570000", i);
    const isLab = i <= 180;
    const refOrder = isLab
      ? labOrdersMeta[(i - 1) % labOrdersMeta.length]
      : paidMktOrders[(i - 181) % paidMktOrders.length];
    const refType = isLab ? "LAB_ORDER" : "MARKETPLACE_ORDER";
    const direction = isLab ? (i % 3 === 0 ? "RETURN_TO_CUSTOMER" : "PICKUP_TO_LAB") : "C2C_SHIPPING";
    const provider = pick(["AHAMOVE", "LALAMOVE", "INTERNAL_DRIVER", "MOCK"]);
    const driverId = driverUserIds[(i - 1) % driverUserIds.length];
    const status = i <= 250 ? "DELIVERED" : i <= 290 ? "IN_TRANSIT" : i <= 320 ? "PICKED_UP" : i <= 340 ? "DRIVER_ASSIGNED" : "ASSIGNING_DRIVER";
    const podKey = status === "DELIVERED" ? poolAssets.pods[(i - 1) % poolAssets.pods.length].key : null;
    const loc = LOCATIONS[i % LOCATIONS.length];
    const daysAgo = status === "DELIVERED" ? randInt(2, 40) : 0;

    dlvTaskRows.push([
      sqlStr(taskId), sqlStr(refType), sqlStr(refOrder.id), sqlStr(direction), sqlStr(provider),
      sqlStr(`DLV-SEED-${String(i).padStart(4, "0")}`), sqlStr(driverId),
      sqlJson({ name: "Người gửi AnalogHub", phone: "+84901234567", address: `18 ${loc.streets[0]}, ${loc.district}, ${loc.city}` }),
      sqlJson({ name: "Người nhận AnalogHub", phone: "+84907654321", address: `99 ${loc.streets[1]}, ${loc.district}, ${loc.city}` }),
      isLab ? "30000.00" : "35000.00", sqlStr(status), sqlStr(podKey),
      sqlTs(daysAgo - 1), sqlTs(daysAgo), 0
    ]);

    const logSteps = status === "DELIVERED" ? ["CREATED", "PICKED_UP", "DELIVERED"] : ["CREATED", status];
    for (let s = 0; s < logSteps.length && dlvLogRows.length < 850; s++) {
      dlvLogRows.push([
        sqlStr(makeUuid("70580000", dlvLogRows.length + 1)),
        sqlStr(taskId),
        sqlStr(logSteps[s]),
        (loc.lat + s * 0.004).toFixed(6),
        (loc.lon + s * 0.004).toFixed(6),
        sqlStr(`Cập nhật trạng thái vận chuyển: ${logSteps[s]}`),
        sqlTs(daysAgo, -s)
      ]);
    }
  }

  for (let i = 1; i <= 150; i++) {
    dlvWebhookRows.push([
      sqlStr(makeUuid("70590000", i)),
      sqlStr(i % 2 === 0 ? "AHAMOVE" : "LALAMOVE"),
      sqlStr(`dlv-evt-seed-${String(i).padStart(4, "0")}`),
      sqlJson({ trackingId: `DLV-SEED-${String(i).padStart(4, "0")}`, status: "DELIVERED" }),
      "'PROCESSED'",
      sqlTs(randInt(1, 35))
    ]);
  }

  sqlChunks.push(...buildBatchInserts(
    "dlv_tasks",
    ["id", "reference_type", "reference_id", "direction", "provider", "external_tracking_id", "assigned_driver_user_id", "pickup_contact_address", "dropoff_contact_address", "shipping_fee_vnd", "status", "proof_of_delivery_s3_key", "pickup_deadline_at", "created_at", "version"],
    dlvTaskRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "dlv_tracking_logs",
    ["id", "delivery_task_id", "status", "latitude", "longitude", "note", "logged_at"],
    dlvLogRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "dlv_webhook_logs",
    ["id", "provider", "webhook_event_id", "raw_payload", "processing_status", "received_at"],
    dlvWebhookRows,
    "ON CONFLICT (webhook_event_id) DO NOTHING"
  ));

  summaryCounts.dlv_tasks = dlvTaskRows.length;
  summaryCounts.dlv_tracking_logs = dlvLogRows.length;
  summaryCounts.dlv_webhook_logs = dlvWebhookRows.length;

  // =========================================================================
  // 9. MESSAGING: 238 conversations, 476 participants, 956 messages
  // =========================================================================
  const convRows = [];
  const partRows = [];
  const msgRows = [];

  for (let i = 1; i <= 238; i++) {
    const convId = makeUuid("70600000", i);
    const isMarket = i <= 160;
    let ctxType = "LAB_ORDER";
    let ctxRefId;
    let userA;
    let userB;
    if (isMarket) {
      const l = listingsMeta[9 + (i % (listingsMeta.length - 9))];
      ctxType = i % 3 === 0 ? "MARKET_ORDER" : "MARKET_LISTING";
      ctxRefId = ctxType === "MARKET_ORDER" && paidMktOrders.length ? paidMktOrders[i % paidMktOrders.length].id : l.id;
      userA = l.sellerId;
      userB = customerUserIds[(i + 5) % customerUserIds.length];
      if (userB === userA) userB = customerUserIds[(i + 6) % customerUserIds.length];
    } else {
      const o = labOrdersMeta[i % labOrdersMeta.length];
      ctxType = "LAB_ORDER";
      ctxRefId = o.id;
      userA = o.customerId;
      userB = o.labOwnerId;
    }

    convRows.push([sqlStr(convId), sqlStr(ctxType), sqlStr(ctxRefId), sqlTs(0, randInt(1, 72)), sqlTs(randInt(4, 30)), 0]);
    partRows.push([sqlStr(makeUuid("70610000", partRows.length + 1)), sqlStr(convId), sqlStr(userA), sqlTs(0, 2), 0]);
    partRows.push([sqlStr(makeUuid("70610000", partRows.length + 1)), sqlStr(convId), sqlStr(userB), sqlTs(0, 5), i % 4 === 0 ? 1 : 0]);

    const msgsPerConv = i <= 4 ? 5 : 4; // 4*5 + 234*4 = 956 (+ 4 demo = 960)
    for (let m = 0; m < msgsPerConv; m++) {
      const sender = m % 2 === 0 ? userB : userA;
      let msgType = "TEXT";
      let content = pick([
        "Chào bạn, cho mình hỏi tình trạng thực tế của máy/đơn hàng hiện tại như thế nào ạ?",
        "Dạ bên mình vừa kiểm tra xong, mọi thứ hoạt động hoàn hảo và đúng mô tả bạn nhé.",
        "Bạn giúp mình đóng gói thêm lớp chống sốc khi gửi chuyển phát nha.",
        "Mình đã xác nhận thông tin và tiến hành bước tiếp theo rồi ạ!"
      ]);
      let meta = {};
      if (m === 2 && i % 2 === 0) {
        msgType = "IMAGE";
        const img = poolAssets.community[(i + m) % poolAssets.community.length];
        content = img.publicUrl;
        meta = { imageKey: img.key, imageUrl: img.publicUrl, caption: "Ảnh kiểm tra thực tế" };
      } else if (m === 3 && isMarket && i % 5 === 0) {
        msgType = "OFFER_CARD";
        content = "Mình gửi đề nghị giá thiện chí qua giao dịch bảo vệ 72h.";
        meta = { offerType: "PRICE", offeredPriceVnd: 4500000, offerStatus: "PENDING" };
      }
      msgRows.push([
        sqlStr(makeUuid("70620000", msgRows.length + 1)),
        sqlStr(convId), sqlStr(sender), sqlStr(msgType), sqlStr(content), sqlJson(meta),
        sqlTs(randInt(1, 10), msgsPerConv - m)
      ]);
    }
  }

  sqlChunks.push(...buildBatchInserts(
    "msg_conversations",
    ["id", "context_type", "context_reference_id", "last_message_at", "created_at", "version"],
    convRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "msg_participants",
    ["id", "conversation_id", "user_id", "last_read_at", "unread_count"],
    partRows,
    "ON CONFLICT (conversation_id, user_id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "msg_messages",
    ["id", "conversation_id", "sender_user_id", "message_type", "content", "metadata_payload", "created_at"],
    msgRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  summaryCounts.msg_conversations = 2 + convRows.length;
  summaryCounts.msg_participants = 4 + partRows.length;
  summaryCounts.msg_messages = 4 + msgRows.length;

  // =========================================================================
  // 10. COMMUNITY: articles, discussions, workshops, registrations, comments, reactions, reports
  // =========================================================================
  const articleRows = [];
  const articlesMeta = [];
  const artCategories = ["FILM_REVIEW", "DARKROOM_TECHNIQUE", "CAMERA_REPAIR", "BEGINNER_GUIDE"];
  for (let i = 1; i <= 116; i++) {
    const id = makeUuid("70630000", i);
    const authorId = expertUserIds[(i - 1) % expertUserIds.length];
    const cat = artCategories[i % artCategories.length];
    const stock = EXTRA_FILM_STOCKS[i % EXTRA_FILM_STOCKS.length];
    const cam = CAMERA_MODELS[i % CAMERA_MODELS.length];
    const cover = poolAssets.community[(i - 1) % poolAssets.community.length];
    const title = `Kinh nghiệm thực chiến với ${stock[2]} và ${cam.brand} #${String(i).padStart(3, "0")}`;
    const slug = `${slugifyVi(title)}`;
    const md = `![Ảnh minh họa ${stock[2]}](${cover.publicUrl})\n\n## Đánh giá thực tế\n\nBài viết chia sẻ thông số đo sáng, chọn máy scan và cách bảo quản cuộn phim **${stock[2]}** (${stock[5]}) khi chụp bằng **${cam.model}**.\n\n- Giữ tốc độ màn trập an toàn theo tiêu cự ống kính.\n- Ghi chú rõ yêu cầu Push/Pull khi đặt lịch trên AnalogHub.`;
    const status = i > 110 ? "DRAFT" : "PUBLISHED";

    articleRows.push([
      sqlStr(id), sqlStr(authorId), sqlStr(slug), sqlStr(title), sqlStr(md),
      sqlStr(cat), sqlStr(status), status === "PUBLISHED" ? "true" : "false", "NULL",
      sqlTs(randInt(2, 60)), 0
    ]);
    articlesMeta.push({ id, title, content: md, cat, status });
  }

  const discRows = [];
  const discIds = [demoIds.disc1, demoIds.disc2, demoIds.disc3, demoIds.disc4];
  for (let i = 1; i <= 276; i++) {
    const id = makeUuid("70640000", i);
    const authorId = customerUserIds[(i - 1) % customerUserIds.length];
    const topic = DISCUSSION_TOPICS[i % DISCUSSION_TOPICS.length];
    const frameId = topic.type === "PHOTO_SHOWCASE" && archiveFramesMeta.length
      ? archiveFramesMeta[i % archiveFramesMeta.length].frameId
      : null;
    discRows.push([
      sqlStr(id), sqlStr(authorId), sqlStr(topic.type),
      sqlStr(`${topic.title} (#${i})`),
      sqlStr(topic.body),
      frameId ? sqlStr(frameId) : "NULL",
      "NULL", "'APPROVED'", "NULL", sqlTs(randInt(1, 45)), 0
    ]);
    discIds.push(id);
  }

  const wsRows = [];
  const wsIds = [demoIds.ws1, demoIds.ws2, demoIds.ws3];
  const wsRegRows = [];
  const wsRegSet = new Set();
  for (let i = 1; i <= 107; i++) {
    const id = makeUuid("70650000", i);
    const orgId = i % 2 === 0 ? expertUserIds[i % expertUserIds.length] : labOwnerUserIds[i % labOwnerUserIds.length];
    const loc = LOCATIONS[i % LOCATIONS.length];
    const wType = i % 2 === 0 ? "PHOTOWALK" : "WORKSHOP";
    const status = i > 95 ? "COMPLETED" : i > 88 ? "FULL" : "OPEN";
    const price = wType === "PHOTOWALK" ? 0 : pick([150000, 200000, 250000, 350000]);
    const daysOffset = status === "COMPLETED" ? randInt(3, 25) : -randInt(2, 25);

    wsRows.push([
      sqlStr(id), sqlStr(orgId), sqlStr(wType),
      sqlStr(`${wType === "PHOTOWALK" ? "Photowalk" : "Workshop Darkroom"} ${loc.district} #${i}`),
      sqlStr(`Giao lưu nhiếp ảnh phim, chia sẻ kỹ thuật đo sáng và tự tráng tại ${loc.city}.`),
      sqlStr(`${20 + i} ${loc.streets[0]}, ${loc.district}, ${loc.city}`),
      sqlTs(daysOffset), sqlTs(daysOffset, -3),
      25, 4, price.toFixed(2), sqlStr(status), sqlTs(randInt(1, 15)), 0
    ]);
    wsIds.push(id);
  }

  // Workshop registrations (~420)
  for (let i = 1; i <= 420; i++) {
    const wsId = wsIds[(i - 1) % wsIds.length];
    const u = users[(i * 5) % users.length];
    const key = `${wsId}:${u.id}`;
    if (wsRegSet.has(key)) continue;
    wsRegSet.add(key);
    const regStatus = i % 5 === 0 ? "ATTENDED" : "CONFIRMED";
    wsRegRows.push([
      sqlStr(makeUuid("70660000", wsRegRows.length + 1)),
      sqlStr(wsId), sqlStr(u.id), sqlStr(regStatus),
      sqlStr(`WS-CHK-${String(i).padStart(4, "0")}`),
      regStatus === "ATTENDED" ? sqlTs(randInt(1, 10)) : "NULL",
      sqlTs(randInt(1, 20)), 0
    ]);
  }

  // Comments: 697 root first, then 200 replies referencing root parent_comment_id
  const rootCommentRows = [];
  const rootCommentMeta = [];
  for (let i = 1; i <= 697; i++) {
    const id = makeUuid("70670000", i);
    const targetType = i % 5 === 0 ? "EXPERT_ARTICLE" : i % 7 === 0 ? "WORKSHOP" : "DISCUSSION_POST";
    const targetId = targetType === "EXPERT_ARTICLE"
      ? articlesMeta[i % articlesMeta.length].id
      : targetType === "WORKSHOP"
        ? wsIds[i % wsIds.length]
        : discIds[i % discIds.length];
    const authorId = users[(i * 3) % users.length].id;
    rootCommentRows.push([
      sqlStr(id), sqlStr(targetType), sqlStr(targetId), "NULL",
      sqlStr(authorId), sqlStr(pick(COMMENTS_POOL)), sqlTs(randInt(1, 30)), 0
    ]);
    rootCommentMeta.push({ id, targetType, targetId });
  }
  const childCommentRows = [];
  for (let i = 1; i <= 200; i++) {
    const id = makeUuid("70680000", i);
    const parent = rootCommentMeta[(i - 1) % rootCommentMeta.length];
    const authorId = users[(i * 7 + 1) % users.length].id;
    childCommentRows.push([
      sqlStr(id), sqlStr(parent.targetType), sqlStr(parent.targetId), sqlStr(parent.id),
      sqlStr(authorId), sqlStr("Cảm ơn bạn đã chia sẻ thông tin chi tiết, rất hữu ích cho người mới!"),
      sqlTs(randInt(0, 15)), 0
    ]);
  }

  // Reactions (~950 deduplicated)
  const reactionRows = [];
  const reactionSet = new Set();
  const rTypes = ["LIKE", "BOOKMARK", "HELPFUL"];
  for (let i = 1; i <= 1100 && reactionRows.length < 950; i++) {
    const targetType = i % 3 === 0 ? "EXPERT_ARTICLE" : i % 4 === 0 ? "COMMENT" : "DISCUSSION_POST";
    const targetId = targetType === "EXPERT_ARTICLE"
      ? articlesMeta[i % articlesMeta.length].id
      : targetType === "COMMENT"
        ? rootCommentMeta[i % rootCommentMeta.length].id
        : discIds[i % discIds.length];
    const userId = users[(i * 11) % users.length].id;
    const rType = rTypes[i % rTypes.length];
    const rk = `${targetType}:${targetId}:${userId}:${rType}`;
    if (reactionSet.has(rk)) continue;
    reactionSet.add(rk);
    reactionRows.push([
      sqlStr(makeUuid("70690000", reactionRows.length + 1)),
      sqlStr(targetType), sqlStr(targetId), sqlStr(userId), sqlStr(rType), sqlTs(randInt(1, 30))
    ]);
  }

  // Content reports (120)
  const reportRows = [];
  for (let i = 1; i <= 120; i++) {
    const targetType = pick(["DISCUSSION_POST", "COMMENT", "MARKETPLACE_LISTING", "LAB_REVIEW"]);
    const targetId = targetType === "MARKETPLACE_LISTING"
      ? listingsMeta[9 + (i % (listingsMeta.length - 9))].id
      : targetType === "COMMENT"
        ? rootCommentMeta[i % rootCommentMeta.length].id
        : discIds[i % discIds.length];
    reportRows.push([
      sqlStr(makeUuid("70700000", i)),
      sqlStr(users[(i * 13) % users.length].id),
      sqlStr(targetType), sqlStr(targetId),
      sqlStr(pick(["SPAM", "OFFENSIVE_LANGUAGE", "MISLEADING_INFO", "DUPLICATE"])),
      sqlStr("Báo cáo tự động từ người dùng để kiểm duyệt viên xem xét."),
      sqlStr(i <= 50 ? "PENDING" : i <= 95 ? "RESOLVED" : "DISMISSED"),
      sqlTs(randInt(1, 20)), 0
    ]);
  }

  sqlChunks.push(...buildBatchInserts(
    "com_expert_articles",
    ["id", "author_expert_id", "slug", "title", "content_markdown", "category", "status", "approved_for_rag", "deleted_at", "created_at", "version"],
    articleRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "com_discussion_posts",
    ["id", "author_user_id", "post_type", "title", "body_markdown", "attached_archive_frame_id", "accepted_answer_comment_id", "moderation_status", "deleted_at", "created_at", "version"],
    discRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "com_workshops",
    ["id", "organizer_user_id", "workshop_type", "title", "description", "location_address", "start_time", "end_time", "max_participants", "current_participants", "ticket_price_vnd", "status", "created_at", "version"],
    wsRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "com_workshop_registrations",
    ["id", "workshop_id", "user_id", "status", "checkin_code", "checked_in_at", "created_at", "version"],
    wsRegRows,
    "ON CONFLICT (workshop_id, user_id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "com_comments",
    ["id", "target_type", "target_id", "parent_comment_id", "author_user_id", "content", "created_at", "version"],
    rootCommentRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "com_comments",
    ["id", "target_type", "target_id", "parent_comment_id", "author_user_id", "content", "created_at", "version"],
    childCommentRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "com_reactions",
    ["id", "target_type", "target_id", "user_id", "reaction_type", "created_at"],
    reactionRows,
    "ON CONFLICT (target_type, target_id, user_id, reaction_type) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "com_content_reports",
    ["id", "reporter_user_id", "target_type", "target_id", "reason", "details", "status", "created_at", "version"],
    reportRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  summaryCounts.com_expert_articles = 4 + articleRows.length;
  summaryCounts.com_discussion_posts = 4 + discRows.length;
  summaryCounts.com_workshops = 3 + wsRows.length;
  summaryCounts.com_workshop_registrations = wsRegRows.length;
  summaryCounts.com_comments = 3 + rootCommentRows.length + childCommentRows.length;
  summaryCounts.com_reactions = reactionRows.length;
  summaryCounts.com_content_reports = reportRows.length;

  // =========================================================================
  // 11. NOTIFICATIONS: 897 notifications, 250 device tokens
  // =========================================================================
  const ntfRows = [];
  for (let i = 1; i <= 897; i++) {
    const uId = users[(i - 1) % users.length].id;
    const isRead = i % 3 !== 0;
    const nType = pick(["LAB_ROLL_DEVELOPING", "ARCHIVE_ROLL_READY", "NEW_OFFER_RECEIVED", "ORDER_SHIPPED", "WORKSHOP_REMINDER"]);
    ntfRows.push([
      sqlStr(makeUuid("70710000", i)),
      sqlStr(uId),
      "NULL",
      sqlStr(nType),
      sqlStr(`Thông báo AnalogHub #${i}: Cập nhật trạng thái mới`),
      sqlStr("Hệ thống vừa ghi nhận cập nhật mới cho đơn hàng hoặc hoạt động cộng đồng của bạn."),
      sqlJson({ seedIndex: i }),
      isRead ? "true" : "false",
      isRead ? sqlTs(randInt(0, 10)) : "NULL",
      sqlTs(randInt(1, 30))
    ]);
  }
  const deviceTokenRows = [];
  for (let i = 1; i <= 250; i++) {
    deviceTokenRows.push([
      sqlStr(makeUuid("70720000", i)),
      sqlStr(users[(i - 1) % users.length].id),
      sqlStr(`fcm-seed-token-${String(i).padStart(4, "0")}-${sha256Hex("dev" + i).slice(0, 16)}`),
      sqlStr(pick(["WEB", "ANDROID", "IOS"])),
      "true",
      sqlTs(randInt(1, 30)),
      sqlTs(0)
    ]);
  }
  sqlChunks.push(...buildBatchInserts(
    "ntf_notifications",
    ["id", "recipient_user_id", "source_event_id", "notification_type", "title", "body", "action_payload", "is_read", "read_at", "created_at"],
    ntfRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "ntf_device_tokens",
    ["id", "user_id", "device_token", "platform", "is_active", "created_at", "updated_at"],
    deviceTokenRows,
    "ON CONFLICT (device_token) DO NOTHING"
  ));

  summaryCounts.ntf_notifications = 3 + ntfRows.length;
  summaryCounts.ntf_device_tokens = deviceTokenRows.length;

  // =========================================================================
  // 12. AI ASSISTANT (with 768-dim normalized vectors & Scan QC metadata)
  // =========================================================================
  const knowledgeRows = [];
  for (let i = 1; i <= 126; i++) {
    const art = articlesMeta[(i - 1) % articlesMeta.length];
    knowledgeRows.push([
      sqlStr(makeUuid("70800000", i)),
      sqlStr(`[${art.title}] Phần ${i}: Lưu ý đo sáng đúng vùng tối, bảo quản phim ở nhiệt độ 10-15°C và chọn quy trình tráng phù hợp (C-41/ECN-2/BW/E-6).`),
      sqlJson({ sourceType: "EXPERT_ARTICLE", articleId: art.id, category: art.cat, chunkIndex: i }),
      makeNormalizedVectorLiteral(800000 + i),
      sqlTs(randInt(1, 30))
    ]);
  }
  sqlChunks.push(...buildBatchInserts(
    "ai_knowledge_chunks",
    ["id", "chunk_text", "metadata", "embedding", "created_at"],
    knowledgeRows,
    "ON CONFLICT (id) DO NOTHING",
    50
  ));

  const labEmbedRows = labsMeta.map((lab, idx) => [
    sqlStr(makeUuid("70810000", idx + 1)),
    sqlStr(lab.id),
    sqlStr(`${lab.name} | ${lab.fullAddress} | ${lab.processes.join(", ")} | ${lab.scanners.join(", ")} | ${lab.bio}`),
    makeNormalizedVectorLiteral(810000 + idx),
    sqlTs(0)
  ]);
  sqlChunks.push(...buildBatchInserts(
    "ai_lab_embeddings",
    ["id", "lab_id", "description", "embedding", "updated_at"],
    labEmbedRows,
    "ON CONFLICT (id) DO UPDATE SET description = EXCLUDED.description, embedding = EXCLUDED.embedding",
    50
  ));

  const listingEmbedRows = listingsMeta.map((m, idx) => [
    sqlStr(makeUuid("70820000", idx + 1)),
    sqlStr(m.id),
    sqlStr(`${m.title} | ${m.category} | ${m.brand} ${m.modelName} | ${m.conditionGrade} | ${m.priceVnd} VND`),
    makeNormalizedVectorLiteral(820000 + idx),
    sqlTs(0)
  ]);
  sqlChunks.push(...buildBatchInserts(
    "ai_listing_embeddings",
    ["id", "listing_id", "features", "embedding", "updated_at"],
    listingEmbedRows,
    "ON CONFLICT (id) DO UPDATE SET features = EXCLUDED.features, embedding = EXCLUDED.embedding",
    50
  ));

  const interactionRows = [];
  for (let i = 1; i <= 750; i++) {
    const iType = pick(["VIEW", "CHAT", "ORDER", "REVIEW"]);
    const score = iType === "ORDER" ? 1.0 : iType === "REVIEW" ? 0.9 : iType === "CHAT" ? 0.7 : 0.4;
    interactionRows.push([
      sqlStr(makeUuid("70830000", i)),
      sqlStr(users[(i * 3) % users.length].id),
      sqlStr(labsMeta[i % labsMeta.length].id),
      sqlStr(iType),
      score.toFixed(2),
      sqlTs(randInt(1, 45))
    ]);
  }
  sqlChunks.push(...buildBatchInserts(
    "ai_user_lab_interactions",
    ["id", "user_id", "lab_id", "interaction_type", "interaction_score", "created_at"],
    interactionRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  const chatSessionRows = [];
  const chatMsgRows = [];
  for (let i = 1; i <= 180; i++) {
    const sessId = makeUuid("70840000", i);
    const uId = users[(i * 2) % users.length].id;
    chatSessionRows.push([
      sqlStr(sessId), sqlStr(uId), sqlStr(i % 4 === 0 ? "CLOSED" : "ACTIVE"),
      sqlTs(randInt(1, 25)), sqlTs(0)
    ]);
    for (let t = 0; t < 2; t++) {
      const qa = AI_QA_PAIRS[(i + t) % AI_QA_PAIRS.length];
      chatMsgRows.push([
        sqlStr(makeUuid("70850000", chatMsgRows.length + 1)),
        sqlStr(sessId), "'USER'", sqlStr(qa.q), randInt(18, 45), sqlTs(randInt(1, 20), 2)
      ]);
      chatMsgRows.push([
        sqlStr(makeUuid("70850000", chatMsgRows.length + 1)),
        sqlStr(sessId), "'ASSISTANT'", sqlStr(qa.a), randInt(95, 220), sqlTs(randInt(1, 20), 1)
      ]);
    }
  }
  sqlChunks.push(...buildBatchInserts(
    "ai_chat_sessions",
    ["id", "user_id", "status", "created_at", "updated_at"],
    chatSessionRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "ai_chat_messages",
    ["id", "session_id", "sender_role", "content", "tokens_used", "created_at"],
    chatMsgRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  // Scan QC reports (450 rows linked to archive frames)
  const qcRows = [];
  for (let i = 0; i < 450 && i < archiveFramesMeta.length; i++) {
    const f = archiveFramesMeta[i];
    const hasDefect = f.qcStatus !== "GOOD";
    const issues = {
      archiveFrameId: f.frameId,
      archiveRollId: f.rollId,
      frameNumber: f.frameNumber,
      labId: f.labId,
      laplacianSharpnessScore: Number((120 + (i % 180)).toFixed(2)),
      exposureMeanLuminance: Number((95 + (i % 65)).toFixed(2)),
      darkPixelRatio: Number((0.05 + (i % 15) * 0.01).toFixed(3)),
      brightPixelRatio: Number((0.04 + (i % 12) * 0.01).toFixed(3)),
      dustScratchBlobCount: f.qcStatus === "DUST_SCRATCH" ? 18 : (i % 4),
      colorCastCieScore: Number((1.2 + (i % 8) * 0.4).toFixed(2)),
      stage1ExecutionTimeMs: 42 + (i % 55),
      stage2Executed: hasDefect,
      visionModelUsed: hasDefect ? "qwen2.5vl:7b" : null,
      detectedDefect: hasDefect ? f.qcStatus : "NONE",
      defectAttribution: f.qcStatus === "DUST_SCRATCH" ? "LAB_SCAN_HANDLING" : f.qcStatus === "LIGHT_LEAK" ? "CAMERA_BODY" : "NONE",
      attributionConfidence: hasDefect ? 0.87 : 0.96,
      visionCritiqueVi: hasDefect ? "Phát hiện lỗi nhẹ trên khung hình scan, cần lưu ý khi hậu kỳ hoặc kiểm tra mút máy." : "Khung hình sắc nét, phơi sáng cân bằng và sạch bụi.",
      recommendedActionVi: hasDefect ? "Kiểm tra lại bản âm bản gốc hoặc vệ sinh mút chắn sáng." : "Có thể sử dụng trực tiếp để chia sẻ hoặc in ấn."
    };
    qcRows.push([
      sqlStr(makeUuid("70860000", i + 1)),
      sqlStr(f.frameId),
      sqlStr(`frame://${f.frameId}`),
      f.qcScore.toFixed(2),
      sqlJson(issues),
      sqlTs(randInt(1, 30))
    ]);
  }
  sqlChunks.push(...buildBatchInserts(
    "ai_scan_qc_reports",
    ["id", "order_id", "scan_image_url", "qc_score", "detected_issues", "created_at"],
    qcRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  const aiUsageRows = [];
  for (let i = 1; i <= 650; i++) {
    const pTok = randInt(120, 650);
    const cTok = randInt(80, 420);
    aiUsageRows.push([
      sqlStr(makeUuid("70870000", i)),
      sqlStr(users[(i - 1) % users.length].id),
      sqlStr(pick(["RAG_CHAT", "SEMANTIC_LAB_SEARCH", "SEMANTIC_LISTING_SEARCH", "FILM_STOCK_ADVISOR", "SCAN_QC"])),
      pTok, cTok, pTok + cTok, sqlTs(randInt(1, 30))
    ]);
  }
  sqlChunks.push(...buildBatchInserts(
    "ai_usage_logs",
    ["id", "user_id", "action", "prompt_tokens", "completion_tokens", "total_tokens", "created_at"],
    aiUsageRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  const rblRunRows = [];
  const rblSampleRows = [];
  for (let i = 1; i <= 100; i++) {
    const runId = makeUuid("70880000", i);
    rblRunRows.push([
      sqlStr(runId),
      sqlStr(`analoghub-rag-v1.${i % 5}`),
      sqlJson({ accuracy: Number((0.86 + (i % 10) * 0.01).toFixed(2)), latency_ms: 140 + (i % 80), recall_at_5: 0.91 }),
      sqlTs(randInt(1, 30))
    ]);
    for (let s = 0; s < 4; s++) {
      const qa = AI_QA_PAIRS[(i + s) % AI_QA_PAIRS.length];
      rblSampleRows.push([
        sqlStr(makeUuid("70890000", rblSampleRows.length + 1)),
        sqlStr(runId), sqlStr(qa.q), sqlStr(qa.a), sqlStr(qa.a),
        s === 3 && i % 10 === 0 ? "false" : "true",
        sqlTs(randInt(1, 30))
      ]);
    }
  }
  sqlChunks.push(...buildBatchInserts(
    "ai_rbl_evaluation_runs",
    ["id", "model_version", "metrics", "run_date"],
    rblRunRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "ai_rbl_evaluation_samples",
    ["id", "run_id", "prompt", "expected_output", "actual_output", "is_passed", "created_at"],
    rblSampleRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  summaryCounts.ai_knowledge_chunks = 24 + knowledgeRows.length;
  summaryCounts.ai_lab_embeddings = labEmbedRows.length;
  summaryCounts.ai_listing_embeddings = listingEmbedRows.length;
  summaryCounts.ai_user_lab_interactions = interactionRows.length;
  summaryCounts.ai_chat_sessions = 3 + chatSessionRows.length;
  summaryCounts.ai_chat_messages = 2 + chatMsgRows.length;
  summaryCounts.ai_scan_qc_reports = qcRows.length;
  summaryCounts.ai_usage_logs = 11 + aiUsageRows.length;
  summaryCounts.ai_rbl_evaluation_runs = rblRunRows.length;
  summaryCounts.ai_rbl_evaluation_samples = rblSampleRows.length;

  // =========================================================================
  // 13. ADMIN & MODERATION: disputes, evidences (with images!), tickets, audit logs
  // =========================================================================
  const disputeRows = [];
  const evidenceRows = [];
  const disputeReasonsLab = ["DAMAGED_NEGATIVE", "SEVERE_SCAN_DEFECT", "SLA_EXTREME_DELAY"];
  const disputeReasonsMkt = ["ITEM_NOT_AS_DESCRIBED", "SHUTTER_METER_DEFECT", "COUNTERFEIT_OR_MISSING_ITEM"];

  for (let i = 1; i <= 110; i++) {
    const disputeId = makeUuid("70900000", i);
    const isLab = i <= 55;
    const ord = isLab
      ? labOrdersMeta[(i - 1) % labOrdersMeta.length]
      : paidMktOrders[(i - 56) % paidMktOrders.length];
    const reporterId = isLab ? ord.customerId : ord.buyerId;
    const respondentId = isLab ? ord.labOwnerId : ord.sellerId;
    const amount = isLab ? ord.totalAmount : ord.totalPayable;

    const status = i <= 25 ? "OPENED"
      : i <= 45 ? "AWAITING_RESPONDENT_EVIDENCE"
        : i <= 60 ? "UNDER_ADMIN_REVIEW"
          : i <= 80 ? "RESOLVED_REFUND_BUYER"
            : i <= 95 ? "RESOLVED_RELEASE_SELLER"
              : "RESOLVED_SPLIT";

    const reasonMeta = {
      _meta: true,
      disputeCode: `DSP-SEED-${String(i).padStart(4, "0")}`,
      disputeType: isLab ? "LAB_ORDER_DISPUTE" : "MARKETPLACE_ORDER_DISPUTE",
      orderCode: ord.code,
      respondentUserId: respondentId,
      reasonCategory: isLab ? disputeReasonsLab[i % 3] : disputeReasonsMkt[i % 3],
      claimDescription: isLab
        ? "Ảnh scan trả về có vệt xước và thiếu khung hình so với bản chụp thực tế."
        : "Tình trạng tốc độ chậm của máy có sai lệch nhẹ so với mô tả ban đầu.",
      requestedRefundAmountVnd: String(Math.round(amount * 0.5))
    };

    const isResolved = status.startsWith("RESOLVED_");
    const resNotes = isResolved
      ? JSON.stringify({
        _meta: true,
        refundToBuyerVnd: status === "RESOLVED_REFUND_BUYER" ? String(amount) : status === "RESOLVED_SPLIT" ? String(Math.round(amount * 0.5)) : "0",
        releaseToSellerVnd: status === "RESOLVED_RELEASE_SELLER" ? String(amount) : status === "RESOLVED_SPLIT" ? String(Math.round(amount * 0.5)) : "0",
        resolvedByAdminId: demoIds.adminUser,
        resolvedAt: new Date(Date.now() - i * 3600 * 1000).toISOString(),
        resolutionNote: "Đã đối chiếu bằng chứng hai bên và xử lý hoàn/giải ngân theo quy định."
      })
      : null;

    disputeRows.push([
      sqlStr(disputeId), sqlStr(ord.id), sqlStr(reporterId),
      sqlStr(JSON.stringify(reasonMeta)), sqlStr(status), sqlStr(resNotes),
      sqlTs(randInt(1, 30)), sqlTs(0)
    ]);

    // 2 evidence photos per dispute -> 220 rows
    for (let ev = 0; ev < 2; ev++) {
      const evAsset = poolAssets.evidences[(i + ev) % poolAssets.evidences.length];
      evidenceRows.push([
        sqlStr(makeUuid("70910000", evidenceRows.length + 1)),
        sqlStr(disputeId),
        sqlStr(ev === 0 ? reporterId : respondentId),
        sqlStr(evAsset.key),
        sqlStr(ev === 0 ? "Ảnh chụp hiện trạng do người khiếu nại cung cấp" : "Ảnh phản hồi đối chiếu từ bên bán/phòng lab"),
        sqlTs(randInt(1, 25))
      ]);
    }
  }

  const ticketRows = [];
  for (let i = 1; i <= 160; i++) {
    const eType = pick(["REVIEW", "LAB_PROFILE", "LISTING", "ROLE_APPLICATION", "LAB_APPROVAL"]);
    const eId = eType === "LISTING"
      ? listingsMeta[9 + (i % (listingsMeta.length - 9))].id
      : labsMeta[i % labsMeta.length].id;
    ticketRows.push([
      sqlStr(makeUuid("70920000", i)),
      sqlStr(eType), sqlStr(eId),
      sqlStr(users[(i * 7) % users.length].id),
      sqlStr(pick(["POLICY_CHECK", "SPAM_CONTENT", "KYC_VERIFICATION", "QUALITY_AUDIT"])),
      sqlStr(i <= 60 ? "PENDING" : "RESOLVED"),
      sqlStr(adminUserIds[i % adminUserIds.length]),
      sqlTs(randInt(1, 30))
    ]);
  }

  const auditRows = [];
  for (let i = 1; i <= 350; i++) {
    const adminId = adminUserIds[i % adminUserIds.length];
    const targetEntity = pick(["LAB_FILM_LAB", "IAM_ROLE_APPLICATION", "ADM_DISPUTE", "MKT_LISTING", "PAY_PAYOUT_REQUEST"]);
    auditRows.push([
      sqlStr(makeUuid("70930000", i)),
      sqlStr(adminId),
      sqlStr(pick(["APPROVE", "REJECT", "RESOLVE_DISPUTE", "HIDE_LISTING", "APPROVE_PAYOUT"])),
      sqlStr(targetEntity),
      sqlStr(labsMeta[i % labsMeta.length].id),
      sqlJson({ status: "PENDING" }),
      sqlJson({ status: "APPROVED", note: `Audit batch #${i}` }),
      sqlStr(`10.0.${(i % 20) + 1}.${(i % 200) + 10}`),
      sqlTs(randInt(1, 45))
    ]);
  }

  sqlChunks.push(...buildBatchInserts(
    "adm_disputes",
    ["id", "order_id", "reporter_id", "reason", "status", "resolution_notes", "created_at", "updated_at"],
    disputeRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "adm_dispute_evidences",
    ["id", "dispute_id", "uploader_id", "file_url", "description", "created_at"],
    evidenceRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "adm_moderation_tickets",
    ["id", "entity_type", "entity_id", "reported_by", "issue_type", "status", "assigned_admin_id", "created_at"],
    ticketRows,
    "ON CONFLICT (id) DO NOTHING"
  ));
  sqlChunks.push(...buildBatchInserts(
    "adm_audit_logs",
    ["id", "admin_id", "action_type", "target_entity", "target_id", "old_values", "new_values", "ip_address", "created_at"],
    auditRows,
    "ON CONFLICT (id) DO NOTHING"
  ));

  summaryCounts.adm_disputes = disputeRows.length;
  summaryCounts.adm_dispute_evidences = evidenceRows.length;
  summaryCounts.adm_moderation_tickets = ticketRows.length;
  summaryCounts.adm_audit_logs = auditRows.length;

  return {
    sqlChunks,
    extraLabsForEs,
    extraListingsForEs,
    summaryCounts
  };
}
