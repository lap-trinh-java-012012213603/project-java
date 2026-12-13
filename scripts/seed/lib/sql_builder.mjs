import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const BCRYPT_ANALOG_123 =
  "$2a$10$O0OEGo79kq4ERptBC1StfuyzD7rDGLiqDl7CMWGuNfKrBGDBBzG.S";

const LAST_NAMES = [
  "Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng",
  "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý", "Trịnh", "Đinh", "Đoàn", "Mai",
  "Tô", "Lâm", "Tạ", "Châu", "Vương", "Cao", "Quách", "Lưu", "Thái", "Hà",
];
const MIDDLE_NAMES = [
  "Gia", "Minh", "Hoàng", "Thanh", "Ngọc", "Thảo", "Khánh", "Quốc", "Anh", "Đức",
  "Bảo", "Phương", "Tuấn", "Hải", "Nhật", "Văn", "Thị", "Hữu", "Xuân", "Kim",
];
const FIRST_NAMES = [
  "Huy", "Quân", "Nam", "Tùng", "Linh", "Trang", "Anh", "Khôi", "Dũng", "Vy",
  "Hiếu", "Long", "Hà", "Nhi", "Kiên", "Phúc", "Thịnh", "Nguyên", "Đạt", "Trung",
  "Bình", "Cường", "Sơn", "Yến", "Ngân", "Tâm", "Hòa", "Khang", "Tú", "My",
];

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
  return `${nsHex8}-0000-4000-8000-${String(index).padStart(12, "0")}`;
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
  return daysAgo >= 0 ? `CURRENT_DATE - ${daysAgo}` : `CURRENT_DATE + ${Math.abs(daysAgo)}`;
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

function vectorLiteralFromArray(vec) {
  return `'[${vec.map((v) => Number(v).toFixed(5)).join(",")}]'::vector`;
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

function buildBatchInserts(table, columns, rows, conflictClause, batchSize = 200) {
  if (!rows.length) return [];
  const chunks = [];
  const colList = columns.join(", ");
  for (let i = 0; i < rows.length; i += batchSize) {
    const slice = rows.slice(i, i + batchSize);
    const valuesSql = slice.map((r) => `(${r.join(", ")})`).join(",\n");
    chunks.push(`INSERT INTO ${table} (${colList})\nVALUES\n${valuesSql}\n${conflictClause};`);
  }
  return chunks;
}

export function loadSeedDatasets(dataDir) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), "utf8"));
  return {
    addresses: read("01_geo_addresses.json"),
    labs: read("02_film_labs.json"),
    filmStocks: read("03_film_stocks.json"),
    marketplaceModels: read("04_marketplace_models.json"),
    archive: read("05_archive_photos.json"),
    opsMedia: read("06_ops_media.json"),
    community: read("06_community_content.json"),
    manifest: read("07_media_manifest.json"),
  };
}

export const DEMO_IDS = {
  customerUser: "5d9aa37a-9f7f-4ea6-a97d-13f7d16ddec3",
  backupCustomerUser: "a0000001-0000-4000-8000-000000000007",
  sellerUser: "a0000001-0000-4000-8000-000000000002",
  labOwnerUser: "a0000001-0000-4000-8000-000000000003",
  expertUser: "a0000001-0000-4000-8000-000000000004",
  adminUser: "a0000001-0000-4000-8000-000000000005",
  shipperUser: "a0000001-0000-4000-8000-000000000006",
};

function getLabUuidForIndex(idx) {
  return makeUuid("b0000001", idx + 1);
}

function getActiveLabUuids(labs) {
  const activeCount = Math.max(1, labs.length - 4);
  return labs.slice(0, activeCount).map((_, idx) => getLabUuidForIndex(idx));
}

export function getDemoTenantUploads(datasets) {
  // First 6 archive rolls belong to phangiahuy10072006@gmail.com with dedicated tenant keys
  const uploads = [];
  const scans = datasets.archive.scans;
  const sheets = datasets.archive.contactSheets;
  const activeLabUuids = getActiveLabUuids(datasets.labs);

  for (let rIdx = 0; rIdx < 6; rIdx++) {
    const labId = activeLabUuids[rIdx % activeLabUuids.length];
    const orderId = makeUuid("c0000001", rIdx + 1);
    const wflRollId = makeUuid("c2000001", rIdx + 1);
    const sheet = sheets[rIdx % sheets.length];
    uploads.push({
      localRelPath: sheet.localRelPath,
      objectKey: `private/tenants/${labId}/orders/${orderId}/rolls/${wflRollId}/contact_sheet.jpg`,
    });
    for (let f = 0; f < 6; f++) {
      const scan = scans[(rIdx * 6 + f) % scans.length];
      const pad = String(f + 1).padStart(2, "0");
      uploads.push({
        localRelPath: scan.origRelPath,
        objectKey: `private/tenants/${labId}/orders/${orderId}/rolls/${wflRollId}/frames/${pad}_original.jpg`,
      });
      uploads.push({
        localRelPath: scan.webRelPath,
        objectKey: `private/tenants/${labId}/orders/${orderId}/rolls/${wflRollId}/frames/${pad}_preview.jpg`,
      });
      uploads.push({
        localRelPath: scan.thumbRelPath,
        objectKey: `private/tenants/${labId}/orders/${orderId}/rolls/${wflRollId}/frames/${pad}_thumb.jpg`,
      });
    }
  }
  return uploads;
}

export function buildSqlAndEsDocs({
  datasets,
  storagePublicBaseUrl,
  assetSizeMap = {},
  ollamaEmbeddings = { knowledge: {}, labs: {}, listings: {} },
  fresh = false,
}) {
  const rng = mulberry32(20261206);
  const randInt = (min, max) => Math.floor(rng() * (max - min + 1)) + min;
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const baseUrl = storagePublicBaseUrl.replace(/\/+$/, "");

  const sqlChunks = ["BEGIN;"];
  const summaryCounts = {};

  if (fresh) {
    sqlChunks.push(`
-- Fresh reset (preserves flyway_schema_history, iam_roles, cfg_fee_configurations, SYSTEM_ESCROW/SYSTEM_REVENUE wallets)
TRUNCATE TABLE
  sys_idempotency_keys,
  outbox_dead_letters,
  event_publication_archive,
  event_publication,
  adm_audit_logs,
  adm_moderation_tickets,
  adm_dispute_evidences,
  adm_disputes,
  ai_rbl_evaluation_samples,
  ai_rbl_evaluation_runs,
  ai_usage_logs,
  ai_scan_qc_reports,
  ai_chat_messages,
  ai_chat_sessions,
  ai_user_lab_interactions,
  ai_listing_embeddings,
  ai_lab_embeddings,
  ai_knowledge_chunks,
  ntf_preferences,
  ntf_device_tokens,
  ntf_notifications,
  com_content_reports,
  com_reactions,
  com_comments,
  com_workshop_registrations,
  com_workshops,
  com_discussion_posts,
  com_expert_articles,
  msg_messages,
  msg_participants,
  msg_conversations,
  dlv_webhook_logs,
  dlv_tracking_logs,
  dlv_tasks,
  mkt_seller_reviews,
  mkt_order_items,
  mkt_orders,
  mkt_offers,
  mkt_listing_images,
  mkt_listings,
  pay_webhook_logs,
  pay_payout_requests,
  pay_refund_requests,
  pay_wallet_ledger_entries,
  pay_escrow_holds,
  pay_transactions,
  arc_frames,
  arc_rolls,
  arc_albums,
  wfl_scan_upload_batches,
  wfl_film_roll_status_logs,
  wfl_film_rolls,
  bkg_lab_order_items,
  bkg_lab_orders,
  lab_reviews,
  lab_daily_analytics,
  lab_capacity_rules,
  lab_service_packages,
  lab_members,
  lab_film_labs,
  iam_role_applications,
  iam_refresh_tokens,
  iam_user_addresses,
  iam_user_roles,
  iam_users,
  cfg_service_categories,
  cfg_system_configurations
CASCADE;
DELETE FROM pay_wallets WHERE wallet_type NOT IN ('SYSTEM_ESCROW', 'SYSTEM_REVENUE');
UPDATE pay_wallets SET available_balance_vnd = 0, locked_balance_vnd = 0 WHERE wallet_type IN ('SYSTEM_ESCROW', 'SYSTEM_REVENUE');
`);
  }

  // 1. System Configurations & Service Categories
  const sysConfigs = [
    ["platform.name", "AnalogHub Vietnam", "STRING", "Tên hiển thị chính thức của nền tảng"],
    ["platform.currency", "VND", "STRING", "Đơn vị tiền tệ giao dịch mặc định"],
    ["escrow.marketplace.inspection_hours", "72", "INTEGER", "Số giờ kiểm tra hàng C2C trước khi giải ngân tự động"],
    ["escrow.lab_order.auto_release_hours", "48", "INTEGER", "Số giờ giữ tiền đơn tráng phim sau khi giao scan"],
    ["archive.raw_retention_days", "30", "INTEGER", "Số ngày lưu giữ file RAW độ phân giải gốc trên object storage"],
    ["archive.max_frames_per_roll", "72", "INTEGER", "Số khung hình tối đa cho một cuộn scan tải lên"],
    ["booking.unpaid_expiry_minutes", "15", "INTEGER", "Thời gian hết hạn thanh toán đơn đặt lịch lab"],
    ["booking.max_rolls_per_order", "20", "INTEGER", "Số cuộn tối đa trong một đơn đặt lịch"],
    ["marketplace.listing_ttl_days", "30", "INTEGER", "Số ngày hiển thị mặc định của tin đăng C2C"],
    ["marketplace.max_images_per_listing", "8", "INTEGER", "Số ảnh tối đa mỗi tin đăng marketplace"],
    ["marketplace.offer_expiry_hours", "48", "INTEGER", "Thời hạn phản hồi đề nghị mua/đổi đồ"],
    ["delivery.pickup_timeout_minutes", "45", "INTEGER", "Thời gian chờ tài xế nhận đơn trước khi timeout"],
  ];
  sqlChunks.push(
    ...buildBatchInserts(
      "cfg_system_configurations",
      ["config_key", "config_value", "value_type", "description", "version"],
      sysConfigs.map((c) => [sqlStr(c[0]), sqlStr(c[1]), sqlStr(c[2]), sqlStr(c[3]), 0]),
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.cfg_system_configurations = sysConfigs.length;

  const serviceCategories = [
    ["11110001-0000-4000-8000-000000000001", "DEV_SCAN_C41", "Tráng & Scan màu C-41", "DEVELOPING", "Quy trình tráng phim âm bản màu phổ thông kèm scan ảnh số", 1],
    ["11110001-0000-4000-8000-000000000002", "DEV_SCAN_ECN2", "Tráng & Scan phim điện ảnh ECN-2", "DEVELOPING", "Rửa lớp than Remjet thủ công và tráng quy trình ECN-2 chuẩn điện ảnh", 2],
    ["11110001-0000-4000-8000-000000000003", "DEV_SCAN_BW", "Tráng & Scan Đen trắng thủ công", "DEVELOPING", "Tráng cuộn đơn bằng thuốc D-76 / Rodinal tùy biến theo ISO", 3],
    ["11110001-0000-4000-8000-000000000004", "DEV_SCAN_E6", "Tráng & Scan dương bản E-6", "DEVELOPING", "Tráng phim slide dương bản E-6 chuẩn nhiệt độ 37.8°C", 4],
    ["11110001-0000-4000-8000-000000000005", "DEV_ONLY", "Chỉ tráng giữ phim gốc", "DEVELOPING", "Chỉ tráng hóa chất và cắt sleeve bảo quản phim gốc", 5],
    ["11110001-0000-4000-8000-000000000006", "DEV_PUSH_PULL", "Tráng Push / Pull tùy biến ISO", "DEVELOPING", "Điều chỉnh thời gian ngâm thuốc theo yêu cầu +/- stop", 6],
    ["11110001-0000-4000-8000-000000000007", "SCAN_NORITSU_4000", "Scan Noritsu HS-1800 (4000px)", "SCANNING", "Quét màu Noritsu độ nét cao xuất JPEG/TIFF", 7],
    ["11110001-0000-4000-8000-000000000008", "SCAN_FRONTIER_SP3000", "Scan Fujifilm Frontier SP-3000", "SCANNING", "Quét ảnh sắc xanh hoài cổ chuẩn Frontier", 8],
    ["11110001-0000-4000-8000-000000000009", "SCAN_DSLR_RAW", "Scan DSLR Macro 16-bit RAW", "SCANNING", "Số hóa âm bản bằng ống kính macro và đèn CRI 95+", 9],
    ["11110001-0000-4000-8000-000000000010", "SCAN_FLEXTIGHT_PRO", "Scan Flextight X5 Mỹ thuật", "SCANNING", "Quét khổ trung 120 và 4x5 cho triển lãm", 10],
    ["11110001-0000-4000-8000-000000000011", "PRINT_DARKROOM_BW", "Rọi ảnh thủ công buồng tối B&W", "PRINTING", "Rọi ảnh trực tiếp trên giấy bạc Ilford Multigrade", 11],
    ["11110001-0000-4000-8000-000000000012", "PRINT_FINE_ART", "In ảnh Fine Art khổ lớn Giclée", "PRINTING", "In pigment 12 màu trên giấy cotton không axit", 12],
  ];
  sqlChunks.push(
    ...buildBatchInserts(
      "cfg_service_categories",
      ["id", "code", "name", "category_group", "description", "display_order", "is_active", "version"],
      serviceCategories.map((c) => [sqlStr(c[0]), sqlStr(c[1]), sqlStr(c[2]), sqlStr(c[3]), sqlStr(c[4]), c[5], "true", 0]),
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.cfg_service_categories = serviceCategories.length;

  // 2. Film Stock Catalog (update 8 V5 rows + insert all 100+ real stocks)
  const stockRows = datasets.filmStocks.map((fsItem, idx) => [
    sqlStr(makeUuid("b2000001", idx + 1)),
    sqlStr(fsItem.code),
    sqlStr(fsItem.brand),
    sqlStr(fsItem.name),
    fsItem.iso,
    sqlStr(fsItem.filmFormat),
    sqlStr(fsItem.processType),
    sqlStr(fsItem.colorBalance),
    sqlStr(fsItem.grainLevel),
    sqlJson(fsItem.characteristicTags),
    0,
  ]);
  sqlChunks.push(
    ...buildBatchInserts(
      "lab_film_stock_catalog",
      ["id", "code", "brand", "name", "iso", "film_format", "process_type", "color_balance", "grain_level", "characteristic_tags", "version"],
      stockRows,
      `ON CONFLICT (code) DO UPDATE SET
        brand = EXCLUDED.brand,
        name = EXCLUDED.name,
        iso = EXCLUDED.iso,
        film_format = EXCLUDED.film_format,
        process_type = EXCLUDED.process_type,
        color_balance = EXCLUDED.color_balance,
        grain_level = EXCLUDED.grain_level,
        characteristic_tags = EXCLUDED.characteristic_tags`,
      100
    )
  );
  summaryCounts.lab_film_stock_catalog = stockRows.length;

  // 3. Users (6 fixed demo accounts + 354 synthetic accounts using real avatars & real VN addresses = 360 users)
  const avatars = datasets.opsMedia.avatars;
  const addresses = datasets.addresses;
  const users = [];
  const demoUsers = [
    {
      id: DEMO_IDS.customerUser,
      email: "phangiahuy10072006@gmail.com",
      phone: "+84901000101",
      name: "Gia Huy Phan",
      roles: ["CUSTOMER"],
      authProvider: "GOOGLE",
      providerId: "117768774766804366124",
      passwordHash: null,
      avatarKey: avatars[0].objectKey,
      prefs: {
        favoriteFormats: ["FMT_135", "FMT_120"],
        favoriteProcesses: ["C41", "ECN2"],
        preferredColorTones: ["WARM_PASTEL", "CINEMATIC_TUNGSTEN"],
        favoriteCameras: ["Nikon FM2n", "Contax T2"],
        shootingLevel: "ENTHUSIAST",
      },
    },
    {
      id: DEMO_IDS.sellerUser,
      email: "nguoiban@analoghub.vn",
      phone: "+84901000102",
      name: "Trần Minh Quân",
      roles: ["CUSTOMER"],
      avatarKey: avatars[1 % avatars.length].objectKey,
      prefs: {
        favoriteFormats: ["FMT_135", "FMT_120"],
        favoriteProcesses: ["C41", "BW"],
        preferredColorTones: ["FINE_GRAIN_BW"],
        favoriteCameras: ["Leica M6 Classic", "Rolleiflex 3.5F Planar"],
        shootingLevel: "COLLECTOR",
      },
    },
    {
      id: DEMO_IDS.labOwnerUser,
      email: "labowner@analoghub.vn",
      phone: "+84901000103",
      name: "Lê Hoàng Nam",
      roles: ["CUSTOMER", "LAB_OWNER"],
      avatarKey: avatars[2 % avatars.length].objectKey,
      prefs: {
        favoriteFormats: ["FMT_135", "FMT_120"],
        favoriteProcesses: ["C41", "ECN2", "BW", "E6"],
        preferredColorTones: ["WARM_PASTEL"],
        favoriteCameras: ["Hasselblad 500C/M"],
        shootingLevel: "LAB_TECHNICIAN",
      },
    },
    {
      id: DEMO_IDS.expertUser,
      email: "chuyengia@analoghub.vn",
      phone: "+84901000104",
      name: "Phạm Thanh Tùng",
      roles: ["CUSTOMER", "EXPERT"],
      avatarKey: avatars[3 % avatars.length].objectKey,
      prefs: {
        favoriteFormats: ["FMT_135", "FMT_120", "FMT_SHEET"],
        favoriteProcesses: ["BW", "ECN2", "C41"],
        preferredColorTones: ["HIGH_CONTRAST_BW"],
        favoriteCameras: ["Nikon F3 HP", "Mamiya RB67 Pro S"],
        shootingLevel: "EXPERT",
      },
    },
    {
      id: DEMO_IDS.adminUser,
      email: "admin@analoghub.vn",
      phone: "+84901000105",
      name: "Quản trị viên AnalogHub",
      roles: ["CUSTOMER", "ADMIN"],
      avatarKey: avatars[4 % avatars.length].objectKey,
      prefs: {},
    },
    {
      id: DEMO_IDS.shipperUser,
      email: "shipper@analoghub.vn",
      phone: "+84901000106",
      name: "Võ Đức Thành",
      roles: ["CUSTOMER", "DELIVERY_PARTNER"],
      avatarKey: avatars[5 % avatars.length].objectKey,
      prefs: {},
    },
  ];

  for (const du of demoUsers) {
    users.push({ ...du, isDemo: true, addr: addresses[users.length % addresses.length] });
  }

  const extraUserCount = 494;
  const tones = ["WARM_PASTEL", "CINEMATIC_TUNGSTEN", "FINE_GRAIN_BW", "HIGH_CONTRAST_BW", "VIBRANT_SLIDE"];
  const levels = ["BEGINNER", "ENTHUSIAST", "COLLECTOR", "PRO_PHOTOGRAPHER"];
  const cameraNames = datasets.marketplaceModels
    .filter((m) => m.category === "CAMERA_BODY")
    .map((m) => `${m.brand} ${m.modelName}`);

  for (let i = 1; i <= extraUserCount; i++) {
    const uid = makeUuid("a0000002", i);
    const fullName = `${LAST_NAMES[i % LAST_NAMES.length]} ${MIDDLE_NAMES[(i * 3) % MIDDLE_NAMES.length]} ${FIRST_NAMES[(i * 7) % FIRST_NAMES.length]}`;
    const roleList = ["CUSTOMER"];
    if (i <= 115) roleList.push("LAB_OWNER");
    else if (i <= 145) roleList.push("EXPERT");
    else if (i <= 180) roleList.push("DELIVERY_PARTNER");
    else if (i <= 185) roleList.push("ADMIN");

    users.push({
      id: uid,
      email: `thanhvien.${String(i).padStart(4, "0")}@analoghub.vn`,
      phone: `+8491${String(1000000 + i).padStart(7, "0")}`,
      name: fullName,
      roles: roleList,
      avatarKey: avatars[(i + 5) % avatars.length].objectKey,
      prefs: {
        favoriteFormats: i % 3 === 0 ? ["FMT_135", "FMT_120"] : ["FMT_135"],
        favoriteProcesses: i % 2 === 0 ? ["C41", "BW"] : ["C41", "ECN2"],
        preferredColorTones: [tones[i % tones.length]],
        favoriteCameras: [cameraNames[i % cameraNames.length]],
        shootingLevel: levels[i % levels.length],
      },
      isDemo: false,
      addr: addresses[(i + 6) % addresses.length],
    });
  }

  const backupCustomer = {
    id: DEMO_IDS.backupCustomerUser,
    email: "khachhang@analoghub.vn",
    phone: "+84901000107",
    name: "Nguyễn Gia Huy (Dự phòng)",
    roles: ["CUSTOMER"],
    authProvider: "LOCAL",
    providerId: null,
    avatarKey: avatars[6 % avatars.length].objectKey,
    prefs: {
      favoriteFormats: ["FMT_135", "FMT_120"],
      favoriteProcesses: ["C41", "ECN2"],
      preferredColorTones: ["WARM_PASTEL", "CINEMATIC_TUNGSTEN"],
      favoriteCameras: ["Nikon FM2n", "Contax T2"],
      shootingLevel: "ENTHUSIAST",
    },
    isDemo: true,
    addr: addresses[0],
  };
  users.push(backupCustomer);

  const demoCustomerUser = users.find((u) => u.id === DEMO_IDS.customerUser);
  const demoSellerUser = users.find((u) => u.id === DEMO_IDS.sellerUser);
  const demoLabOwnerUser = users.find((u) => u.id === DEMO_IDS.labOwnerUser);
  const demoExpertUser = users.find((u) => u.id === DEMO_IDS.expertUser);
  const syntheticUsers = users.filter((u) => !u.isDemo);

  const userRows = users.map((u) => [
    sqlStr(u.id),
    sqlStr(u.email),
    sqlStr(u.phone),
    u.passwordHash === null ? "NULL" : sqlStr(BCRYPT_ANALOG_123),
    sqlStr(u.name),
    sqlStr(u.avatarKey),
    "'ACTIVE'",
    sqlStr(u.authProvider || "LOCAL"),
    u.providerId ? sqlStr(u.providerId) : "NULL",
    sqlJson(u.prefs),
    "NULL",
    0,
  ]);
  sqlChunks.push(
    ...buildBatchInserts(
      "iam_users",
      ["id", "email", "phone_number", "password_hash", "full_name", "avatar_key", "account_status", "auth_provider", "provider_id", "style_preferences", "deleted_at", "version"],
      userRows,
      `ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        phone_number = EXCLUDED.phone_number,
        password_hash = EXCLUDED.password_hash,
        full_name = EXCLUDED.full_name,
        avatar_key = EXCLUDED.avatar_key,
        account_status = 'ACTIVE',
        auth_provider = EXCLUDED.auth_provider,
        provider_id = EXCLUDED.provider_id,
        deleted_at = NULL,
        style_preferences = EXCLUDED.style_preferences`
    )
  );
  summaryCounts.iam_users = userRows.length;

  const userRoleRows = [];
  for (const u of users) {
    for (const rCode of u.roles) {
      userRoleRows.push([
        sqlStr(makeUuid("a0100001", userRoleRows.length + 1)),
        sqlStr(u.id),
        `(SELECT id FROM iam_roles WHERE code = ${sqlStr(rCode)})`,
        sqlTs(randInt(10, 120)),
        0,
      ]);
    }
  }
  sqlChunks.push(
    ...buildBatchInserts(
      "iam_user_roles",
      ["id", "user_id", "role_id", "granted_at", "version"],
      userRoleRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.iam_user_roles = userRoleRows.length;

  // User addresses (2 addresses for demo customer, 1+ real VN address per user = ~450 addresses)
  const addressRows = [];
  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    const a1 = u.addr;
    addressRows.push([
      sqlStr(makeUuid("a0000003", addressRows.length + 1)),
      sqlStr(u.id),
      sqlStr(u.name),
      sqlStr(u.phone),
      sqlStr(a1.fullAddress),
      sqlStr(a1.wardCode),
      sqlStr(a1.districtCode),
      sqlStr(a1.provinceCode),
      a1.latitude,
      a1.longitude,
      "true",
      0,
    ]);
    if (i < 250 || u.isDemo) {
      const a2 = addresses[(i * 7 + 13) % addresses.length];
      addressRows.push([
        sqlStr(makeUuid("a0000003", addressRows.length + 1)),
        sqlStr(u.id),
        sqlStr(u.name),
        sqlStr(u.phone),
        sqlStr(a2.fullAddress),
        sqlStr(a2.wardCode),
        sqlStr(a2.districtCode),
        sqlStr(a2.provinceCode),
        a2.latitude,
        a2.longitude,
        "false",
        0,
      ]);
    }
  }
  sqlChunks.push(
    ...buildBatchInserts(
      "iam_user_addresses",
      ["id", "user_id", "recipient_name", "recipient_phone", "full_address", "ward_code", "district_code", "province_code", "latitude", "longitude", "is_default", "version"],
      addressRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.iam_user_addresses = addressRows.length;

  // Refresh tokens + Role applications
  const refreshRows = [];
  for (let i = 0; i < 500; i++) {
    const u = users[i % users.length];
    refreshRows.push([
      sqlStr(makeUuid("a0200001", i + 1)),
      sqlStr(u.id),
      sqlStr(makeUuid("a0210001", i + 1)),
      sqlStr(sha256Hex(`seed-refresh-${i + 1}`)),
      sqlStr(i % 2 === 0 ? "AnalogHub Web (Chrome 131 / Windows)" : "AnalogHub Mobile (Flutter Android)"),
      sqlTs(-30),
      i % 6 === 0 ? sqlTs(1) : "NULL",
      0,
    ]);
  }
  sqlChunks.push(
    ...buildBatchInserts(
      "iam_refresh_tokens",
      ["id", "user_id", "token_family_id", "token_hash", "device_info", "expires_at", "revoked_at", "version"],
      refreshRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.iam_refresh_tokens = refreshRows.length;

  const evMedia = datasets.opsMedia.evidences;
  const roleAppRows = [];
  const requestedRoles = ["LAB_OWNER", "EXPERT", "DELIVERY_PARTNER"];
  for (let i = 0; i < 90; i++) {
    const applicant = users[190 + (i % 150)];
    const reqRole = requestedRoles[i % 3];
    const status = i < 25 ? "PENDING" : i < 75 ? "APPROVED" : "REJECTED";
    const addr = applicant.addr;
    const payload = {
      businessName: reqRole === "LAB_OWNER" ? `Lab Phim ${addr.districtName}` : undefined,
      fullAddress: addr.fullAddress,
      districtCode: addr.districtCode,
      provinceCode: addr.provinceCode,
      yearsOfExperience: 2 + (i % 8),
      labPhotoS3Keys: [datasets.labs[i % datasets.labs.length].coverObjectKey],
      evidenceDocumentKeys: [evMedia[i % evMedia.length].objectKey],
      idCardImageKeys: [evMedia[(i + 5) % evMedia.length].objectKey],
    };
    roleAppRows.push([
      sqlStr(makeUuid("a0300001", i + 1)),
      sqlStr(applicant.id),
      sqlStr(reqRole),
      sqlJson(payload),
      sqlStr(status),
      status === "PENDING" ? "NULL" : sqlStr(DEMO_IDS.adminUser),
      status === "PENDING" ? "NULL" : sqlStr(status === "APPROVED" ? "Hồ sơ đầy đủ, đạt tiêu chuẩn kỹ thuật." : "Cần bổ sung ảnh chứng minh thiết bị thực tế."),
      status === "PENDING" ? "NULL" : sqlTs(randInt(1, 20)),
      0,
    ]);
  }
  sqlChunks.push(
    ...buildBatchInserts(
      "iam_role_applications",
      ["id", "user_id", "requested_role", "portfolio_payload", "status", "reviewed_by_admin_id", "review_note", "reviewed_at", "version"],
      roleAppRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.iam_role_applications = roleAppRows.length;

  // 4. Film Labs (all real collected labs) + Lab Members + Packages + Capacity Rules + Daily Analytics
  const DEMO_LAB_INDICES = new Set([0, 1, 2, 3, 4, 5, 26, 27]);
  const labOwners = users.filter((u) => u.roles.includes("LAB_OWNER"));
  const nonDemoLabOwners = labOwners.filter((u) => u.id !== DEMO_IDS.labOwnerUser);
  const labsMeta = datasets.labs.map((lab, idx) => {
    const owner = DEMO_LAB_INDICES.has(idx)
      ? demoLabOwnerUser
      : nonDemoLabOwners[idx % nonDemoLabOwners.length];
    return {
      ...lab,
      uuid: getLabUuidForIndex(idx),
      ownerUserId: owner.id,
      status: idx < datasets.labs.length - 4 ? "ACTIVE" : idx % 2 === 0 ? "PENDING_APPROVAL" : "PAUSED",
    };
  });

  const labRows = labsMeta.map((l) => [
    sqlStr(l.uuid),
    sqlStr(l.ownerUserId),
    sqlStr(l.slug),
    sqlStr(l.name),
    sqlStr(l.bio),
    sqlStr(l.phone),
    sqlStr(l.fullAddress),
    sqlStr(l.districtCode),
    sqlStr(l.provinceCode),
    l.latitude,
    l.longitude,
    sqlJson(l.operatingHours),
    sqlStr(l.status),
    "4.80",
    "0",
    0,
  ]);
  sqlChunks.push(
    ...buildBatchInserts(
      "lab_film_labs",
      ["id", "owner_user_id", "slug", "name", "bio", "phone", "full_address", "district_code", "province_code", "latitude", "longitude", "operating_hours", "status", "avg_rating", "review_count", "version"],
      labRows,
      `ON CONFLICT (id) DO UPDATE SET
        owner_user_id = EXCLUDED.owner_user_id,
        name = EXCLUDED.name,
        bio = EXCLUDED.bio,
        full_address = EXCLUDED.full_address,
        district_code = EXCLUDED.district_code,
        province_code = EXCLUDED.province_code,
        latitude = EXCLUDED.latitude,
        longitude = EXCLUDED.longitude,
        status = EXCLUDED.status`
    )
  );
  summaryCounts.lab_film_labs = labRows.length;

  const labMemberRows = [];
  const seenLabMember = new Set();
  for (let i = 0; i < labsMeta.length; i++) {
    const l = labsMeta[i];
    const keyOwner = `${l.uuid}|${l.ownerUserId}`;
    if (!seenLabMember.has(keyOwner)) {
      seenLabMember.add(keyOwner);
      labMemberRows.push([sqlStr(makeUuid("b0100001", labMemberRows.length + 1)), sqlStr(l.uuid), sqlStr(l.ownerUserId), "'OWNER'", "true", 0]);
    }
    const tech = syntheticUsers[(20 + i) % syntheticUsers.length];
    const keyTech = `${l.uuid}|${tech.id}`;
    if (!seenLabMember.has(keyTech)) {
      seenLabMember.add(keyTech);
      labMemberRows.push([sqlStr(makeUuid("b0100001", labMemberRows.length + 1)), sqlStr(l.uuid), sqlStr(tech.id), "'TECHNICIAN'", "true", 0]);
    }
  }
  sqlChunks.push(
    ...buildBatchInserts(
      "lab_members",
      ["id", "lab_id", "user_id", "member_role", "is_active", "version"],
      labMemberRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.lab_members = labMemberRows.length;

  const pkgRows = [];
  const packagesByLab = new Map();
  const capRows = [];
  for (let i = 0; i < labsMeta.length; i++) {
    const l = labsMeta[i];
    const labPkgs = [];
    for (const proc of l.supportedProcesses) {
      const basePrice = proc === "C41" ? 65000 : proc === "BW" ? 75000 : proc === "ECN2" ? 85000 : 150000;
      const catCode = proc === "C41" ? "DEV_SCAN_C41" : proc === "ECN2" ? "DEV_SCAN_ECN2" : proc === "BW" ? "DEV_SCAN_BW" : "DEV_SCAN_E6";
      for (const fmt of l.supportedFormats) {
        const res = proc === "E6" ? "HIGH_4000" : "STD_2000";
        const fmtFactor = fmt === "FMT_135" ? 0 : fmt === "FMT_120" ? 15000 : 60000;
        const price = basePrice + fmtFactor + (i % 3) * 5000;
        const pkgId = makeUuid("b1000001", pkgRows.length + 1);
        const pkgName = `Tráng & Scan ${proc} (${fmt.replace("FMT_", "")}) - ${res === "STD_2000" ? "Standard" : "Hi-Res"}`;
        pkgRows.push([
          sqlStr(pkgId),
          sqlStr(l.uuid),
          sqlStr(catCode),
          sqlStr(pkgName),
          sqlStr(fmt),
          sqlStr(proc),
          sqlStr(res),
          price.toFixed(2),
          l.estimatedTurnaroundHours,
          "true",
          0,
        ]);
        labPkgs.push({ id: pkgId, name: pkgName, format: fmt, process: proc, scanResolution: res, price });
      }
      // Extra Hi-Res package for C41 135
      if (proc === "C41" && l.supportedFormats.includes("FMT_135")) {
        const pkgId = makeUuid("b1000001", pkgRows.length + 1);
        const price = 110000 + (i % 4) * 5000;
        const pkgName = "Tráng & Scan C-41 (135) - TIFF 16-bit Ultra 6000px";
        pkgRows.push([
          sqlStr(pkgId),
          sqlStr(l.uuid),
          "'SCAN_NORITSU_4000'",
          sqlStr(pkgName),
          "'FMT_135'",
          "'C41'",
          "'ULTRA_TIFF_6000'",
          price.toFixed(2),
          l.estimatedTurnaroundHours + 6,
          "true",
          0,
        ]);
        labPkgs.push({ id: pkgId, name: pkgName, format: "FMT_135", process: "C41", scanResolution: "ULTRA_TIFF_6000", price });
      }

      capRows.push([
        sqlStr(makeUuid("b1100001", capRows.length + 1)),
        sqlStr(l.uuid),
        sqlStr(proc),
        proc === "C41" ? 45 : proc === "E6" ? 10 : 20,
        randInt(0, 8),
        l.estimatedTurnaroundHours,
        proc === "E6" ? 24 : 4,
        "true",
        0,
      ]);
    }
    packagesByLab.set(l.uuid, labPkgs);
  }
  sqlChunks.push(
    ...buildBatchInserts(
      "lab_service_packages",
      ["id", "lab_id", "category_code", "name", "film_format", "process_type", "scan_resolution", "unit_price_vnd", "estimated_hours", "is_active", "version"],
      pkgRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.lab_service_packages = pkgRows.length;

  sqlChunks.push(
    ...buildBatchInserts(
      "lab_capacity_rules",
      ["id", "lab_id", "process_type", "max_daily_rolls", "current_queued_rolls", "base_turnaround_hours", "penalty_hours_per_batch", "is_accepting_orders", "version"],
      capRows,
      "ON CONFLICT (lab_id, process_type) DO UPDATE SET max_daily_rolls = EXCLUDED.max_daily_rolls"
    )
  );
  summaryCounts.lab_capacity_rules = capRows.length;

  const analyticsRows = [];
  for (let i = 0; i < labsMeta.length; i++) {
    const l = labsMeta[i];
    for (let d = 0; d < 7; d++) {
      const rec = 4 + ((i + d) % 12);
      const comp = Math.max(2, rec - (d % 3));
      const gross = comp * 115000;
      const net = Math.round(gross * 0.95);
      analyticsRows.push([
        sqlStr(makeUuid("b1200001", analyticsRows.length + 1)),
        sqlStr(l.uuid),
        sqlDate(d),
        rec,
        comp,
        comp + (d % 4),
        d === 2 && i % 5 === 0 ? 1 : 0,
        d === 4 && i % 7 === 0 ? 1 : 0,
        gross.toFixed(2),
        net.toFixed(2),
        l.estimatedTurnaroundHours.toFixed(2),
        0,
      ]);
    }
  }
  sqlChunks.push(
    ...buildBatchInserts(
      "lab_daily_analytics",
      ["id", "lab_id", "metric_date", "orders_received", "orders_completed", "rolls_processed", "rolls_blank_count", "rolls_sla_breached", "gross_revenue_vnd", "net_revenue_vnd", "avg_turnaround_hours", "version"],
      analyticsRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.lab_daily_analytics = analyticsRows.length;

  // 5. Wallets for all users
  const walletRows = users.map((u, idx) => {
    const lockedVnd =
      u.id === DEMO_IDS.labOwnerUser ? 1500000 : u.isDemo ? 350000 : 0;
    return [
      sqlStr(makeUuid("a5000001", idx + 1)),
      sqlStr(u.id),
      u.roles.includes("LAB_OWNER") ? "'LAB_WALLET'" : "'USER_WALLET'",
      (u.isDemo ? 18500000 : randInt(250, 8500) * 1000).toFixed(2),
      lockedVnd.toFixed(2),
      "'VND'",
      0,
    ];
  });
  const walletIdByUserId = new Map(users.map((u, idx) => [u.id, makeUuid("a5000001", idx + 1)]));
  sqlChunks.push(
    ...buildBatchInserts(
      "pay_wallets",
      ["id", "owner_user_id", "wallet_type", "available_balance_vnd", "locked_balance_vnd", "currency", "version"],
      walletRows,
      "ON CONFLICT (owner_user_id) DO UPDATE SET available_balance_vnd = EXCLUDED.available_balance_vnd, locked_balance_vnd = EXCLUDED.locked_balance_vnd"
    )
  );
  summaryCounts.pay_wallets = walletRows.length;

  // 6. Bookings, Workflow Film Rolls, Lab Reviews, Digital Archive (Albums, Rolls, Frames)
  const activeLabs = labsMeta.filter((l) => l.status === "ACTIVE");
  const stockCatalog = datasets.filmStocks;
  const scans = datasets.archive.scans;
  const sheets = datasets.archive.contactSheets;
  const demoTenantUploads = getDemoTenantUploads(datasets);

  const labOrderRows = [];
  const labOrderItemRows = [];
  const wflRollRows = [];
  const wflLogRows = [];
  const wflBatchRows = [];
  const labReviewRows = [];
  const albumRows = [];
  const arcRollRows = [];
  const arcFrameRows = [];
  const qcRows = [];
  const labOrdersMeta = [];
  const reviewAggByLab = new Map();

  const totalLabOrders = 900;
  for (let i = 1; i <= totalLabOrders; i++) {
    const orderId = makeUuid("c0000001", i);
    const isDemoOrder = i <= 16;
    const customer =
      i <= 12
        ? demoCustomerUser
        : i <= 16
        ? backupCustomer
        : syntheticUsers[i % syntheticUsers.length];
    const lab = isDemoOrder
      ? activeLabs[(i - 1) % 6]
      : activeLabs[(i - 1) % activeLabs.length];
    const pkgs = packagesByLab.get(lab.uuid);

    let status = "COMPLETED";
    if (i === 7 || i === 8) status = "IN_LAB_PROCESSING";
    else if (i === 9 || i === 10) status = "PAID_WAITING_FILM";
    else if (i === 11) status = "SCAN_DELIVERED";
    else if (i === 12) status = "DISPUTED";
    else if (i > 720 && i <= 810) status = "IN_LAB_PROCESSING";
    else if (i > 810 && i <= 865) status = "SCAN_DELIVERED";
    else if (i > 865 && i <= 885) status = "PAID_WAITING_FILM";
    else if (i > 885) status = "DISPUTED";

    const itemCount = i <= 6 ? 1 : (i % 2) + 1;
    let totalRolls = 0;
    let subtotal = 0;
    const daysAgo = status === "COMPLETED" ? randInt(3, 60) : randInt(0, 3);
    const orderCode = `AH-LAB-${String(i).padStart(5, "0")}`;

    const itemRecordsForOrder = [];
    for (let itIdx = 0; itIdx < itemCount; itIdx++) {
      const pkg = pkgs[(i + itIdx) % pkgs.length];
      const matchingStocks = stockCatalog.filter((s) => s.processType === pkg.process && s.filmFormat === pkg.format);
      const stock = matchingStocks.length ? matchingStocks[(i + itIdx) % matchingStocks.length] : stockCatalog[(i + itIdx) % stockCatalog.length];
      const qty = i <= 6 ? 1 : (itIdx === 0 && i % 4 === 0 ? 2 : 1);
      totalRolls += qty;
      subtotal += pkg.price * qty;

      const itemId = makeUuid("c1000001", labOrderItemRows.length + 1);
      labOrderItemRows.push([
        sqlStr(itemId),
        sqlStr(orderId),
        sqlStr(pkg.id),
        `(SELECT id FROM lab_film_stock_catalog WHERE code = ${sqlStr(stock.code)})`,
        sqlStr(pkg.name),
        sqlStr(pkg.format),
        sqlStr(pkg.process),
        sqlStr(pkg.scanResolution),
        qty,
        pkg.price.toFixed(2),
        i % 9 === 0 ? 1 : 0,
        i % 5 === 0 ? "'Giữ lại vỏ film và cắt sleeve 6 frame/dải.'" : "NULL",
      ]);
      itemRecordsForOrder.push({ itemId, pkg, stock, qty });
    }

    const fulfillmentIn = i % 3 === 0 ? "PICKUP_DELIVERY" : "SELF_DROP_OFF";
    const fulfillmentOut = i % 4 === 0 ? "RETURN_DELIVERY_NEGATIVE" : "DIGITAL_ONLY";
    const deliveryFee = (fulfillmentIn === "PICKUP_DELIVERY" ? 25000 : 0) + (fulfillmentOut === "RETURN_DELIVERY_NEGATIVE" ? 25000 : 0);
    const totalAmount = subtotal + deliveryFee;

    labOrderRows.push([
      sqlStr(orderId),
      sqlStr(orderCode),
      sqlStr(customer.id),
      sqlStr(lab.uuid),
      sqlStr(status),
      sqlStr(fulfillmentIn),
      sqlStr(fulfillmentOut),
      "'HOLD_30_DAYS'",
      totalRolls,
      subtotal.toFixed(2),
      deliveryFee.toFixed(2),
      "0.00",
      totalAmount.toFixed(2),
      sqlTs(daysAgo - 1),
      "NULL",
      sqlTs(daysAgo),
      0,
    ]);
    labOrdersMeta.push({ id: orderId, code: orderCode, customer, lab, status, totalAmount, daysAgo, deliveryFee });

    // Create physical film roll(s) for each item
    for (const rec of itemRecordsForOrder) {
      for (let q = 0; q < rec.qty; q++) {
        const rollIdx = wflRollRows.length + 1;
        const rollId = makeUuid("c2000001", rollIdx);
        const rollCode = `AH-ROLL-${String(rollIdx).padStart(5, "0")}`;
        const wflStatus =
          status === "COMPLETED" || status === "SCAN_DELIVERED"
            ? "COMPLETED"
            : status === "IN_LAB_PROCESSING"
            ? (rollIdx % 2 === 0 ? "DEVELOPING" : "SCANNING")
            : status === "PAID_WAITING_FILM"
            ? "AWAITING_CHECKIN"
            : "COMPLETED";

        wflRollRows.push([
          sqlStr(rollId),
          sqlStr(orderId),
          sqlStr(rec.itemId),
          sqlStr(lab.uuid),
          sqlStr(customer.id),
          sqlStr(rollCode),
          sqlStr(sha256Hex(`qr-token-${rollCode}`)),
          sqlStr(rec.pkg.format),
          sqlStr(rec.pkg.process),
          sqlStr(rec.pkg.scanResolution),
          i % 9 === 0 ? 1 : 0,
          sqlStr(wflStatus),
          "false",
          wflStatus === "AWAITING_CHECKIN" ? "NULL" : sqlTs(daysAgo, 2),
          sqlTs(daysAgo - 1),
          wflStatus === "COMPLETED" ? sqlTs(daysAgo, 18) : "NULL",
        ]);

        wflLogRows.push([
          sqlStr(makeUuid("c2100001", wflLogRows.length + 1)),
          sqlStr(rollId),
          sqlStr(lab.uuid),
          "NULL",
          "'AWAITING_CHECKIN'",
          sqlStr(customer.id),
          "'Khởi tạo mã QR cuộn phim từ đơn hàng'",
          sqlTs(daysAgo),
        ]);
        if (wflStatus !== "AWAITING_CHECKIN") {
          wflLogRows.push([
            sqlStr(makeUuid("c2100001", wflLogRows.length + 1)),
            sqlStr(rollId),
            sqlStr(lab.uuid),
            "'AWAITING_CHECKIN'",
            "'CHECKED_IN'",
            sqlStr(lab.ownerUserId),
            "'Đã nhận cuộn phim vật lý tại quầy'",
            sqlTs(daysAgo, 2),
          ]);
        }
        if (wflStatus === "COMPLETED") {
          wflLogRows.push([
            sqlStr(makeUuid("c2100001", wflLogRows.length + 1)),
            sqlStr(rollId),
            sqlStr(lab.uuid),
            "'POST_PROCESSING_QC'",
            "'COMPLETED'",
            sqlStr(lab.ownerUserId),
            "'Hoàn tất upload file scan vào Kho ảnh số'",
            sqlTs(daysAgo, 18),
          ]);
        }

        // Archive roll & real frames for COMPLETED / SCAN_DELIVERED orders
        if (wflStatus === "COMPLETED") {
          const isDemoRoll = i <= 6 && q === 0;
          const arcRollId = makeUuid("d1000001", arcRollRows.length + 1);
          const albumId = isDemoRoll
            ? makeUuid("d0000001", i <= 3 ? 1 : 2)
            : makeUuid("d0000001", 3 + (arcRollRows.length % 298));
          const frameCount = isDemoRoll ? 6 : 4;
          const sheet = sheets[arcRollRows.length % sheets.length];
          const contactKey = isDemoRoll
            ? `private/tenants/${lab.uuid}/orders/${orderId}/rolls/${rollId}/contact_sheet.jpg`
            : sheet.objectKey;

          let rollBytes = 0;
          const batchS3Prefix = isDemoRoll
            ? `private/tenants/${lab.uuid}/orders/${orderId}/rolls/${rollId}/frames`
            : "private/tenants/seed-pool/frames";

          for (let f = 0; f < frameCount; f++) {
            const scan = isDemoRoll
              ? scans[((i - 1) * 6 + f) % scans.length]
              : scans[(arcRollRows.length * 4 + f) % scans.length];
            const pad = String(f + 1).padStart(2, "0");
            const kOrig = isDemoRoll
              ? `private/tenants/${lab.uuid}/orders/${orderId}/rolls/${rollId}/frames/${pad}_original.jpg`
              : scan.origKey;
            const kWeb = isDemoRoll
              ? `private/tenants/${lab.uuid}/orders/${orderId}/rolls/${rollId}/frames/${pad}_preview.jpg`
              : scan.webKey;
            const kThumb = isDemoRoll
              ? `private/tenants/${lab.uuid}/orders/${orderId}/rolls/${rollId}/frames/${pad}_thumb.jpg`
              : scan.thumbKey;
            const sz = assetSizeMap[kOrig] || scan.origSizeBytes;
            rollBytes += sz;

            const frameId = makeUuid("d2000001", arcFrameRows.length + 1);
            const qc = scan.qc;
            arcFrameRows.push([
              sqlStr(frameId),
              sqlStr(arcRollId),
              sqlStr(customer.id),
              f + 1,
              sqlStr(kOrig),
              sqlStr(kWeb),
              sqlStr(kThumb),
              scan.widthPx,
              scan.heightPx,
              sz,
              sqlStr(scan.origSha256),
              sqlStr(qc.qcStatus),
              qc.qcOverallScore.toFixed(2),
              sqlJson({
                camera: scan.cameraModel,
                lens: scan.lensModel,
                filmStock: rec.stock.name,
                location: scan.locationVi,
                iso: scan.iso,
                scanner: lab.scannerModels[0] || "NORITSU_HS1800",
              }),
              f === 0 || (isDemoRoll && f === 2) ? "true" : "false",
              0,
            ]);

            if (qcRows.length < 400) {
              qcRows.push([
                sqlStr(makeUuid("70860000", qcRows.length + 1)),
                sqlStr(frameId),
                sqlStr(kWeb),
                qc.qcOverallScore.toFixed(2),
                sqlJson({
                  archiveFrameId: frameId,
                  archiveRollId: arcRollId,
                  frameNumber: f + 1,
                  labId: lab.uuid,
                  laplacianSharpnessScore: qc.laplacianSharpnessScore,
                  exposureMeanLuminance: qc.exposureMeanLuminance,
                  darkPixelRatio: qc.darkPixelRatio,
                  brightPixelRatio: qc.brightPixelRatio,
                  dustScratchBlobCount: qc.dustScratchBlobCount,
                  colorCastCieScore: qc.colorCastCieScore,
                  stage1ExecutionTimeMs: 42 + (f * 7),
                  stage2Executed: qc.qcStatus !== "GOOD",
                  detectedDefect: qc.qcStatus === "GOOD" ? "NONE" : qc.qcStatus,
                  defectAttribution: qc.qcStatus === "GOOD" ? "NONE" : (qc.qcStatus === "DUST_SCRATCH" || qc.qcStatus === "LIGHT_LEAK" ? "LAB_OR_CAMERA" : "EXPOSURE"),
                  attributionConfidence: qc.qcStatus === "GOOD" ? 0.96 : 0.84,
                  visionCritiqueVi:
                    qc.qcStatus === "GOOD"
                      ? "Khung hình sắc nét, vùng sáng tối cân bằng, không phát hiện lỗi tráng scan."
                      : `Phát hiện dấu hiệu ${qc.qcStatus} (điểm QC ${qc.qcOverallScore}/100), nên kiểm tra lại cân bằng sáng/màu.`,
                }),
                sqlTs(daysAgo),
              ]);
            }
          }

          wflBatchRows.push([
            sqlStr(makeUuid("c2200001", wflBatchRows.length + 1)),
            sqlStr(rollId),
            sqlStr(lab.uuid),
            "'COMPLETED'",
            frameCount,
            frameCount,
            sqlStr(batchS3Prefix),
            sqlTs(daysAgo, 18),
            0,
          ]);

          const rollScan0 = scans[arcRollRows.length % scans.length];
          arcRollRows.push([
            sqlStr(arcRollId),
            sqlStr(customer.id),
            sqlStr(albumId),
            sqlStr(rollId),
            sqlStr(orderId),
            sqlStr(lab.uuid),
            `(SELECT id FROM lab_film_stock_catalog WHERE code = ${sqlStr(rec.stock.code)})`,
            sqlStr(`${rec.stock.name} — ${rollScan0.locationVi}`),
            sqlStr(rollScan0.cameraModel),
            sqlStr(rollScan0.lensModel),
            rec.stock.iso,
            sqlDate(daysAgo + 5),
            sqlStr(rec.pkg.process),
            sqlStr(lab.scannerModels[0] || "NORITSU_HS1800"),
            sqlStr(contactKey),
            frameCount,
            rollBytes,
            sqlTs(-30),
            0,
          ]);
        }
      }
    }

    // Lab Review for COMPLETED orders (5.00 for all 8 demo labs, <5.00 for others so Page 1 belongs to labowner)
    const isDemoLab = lab.ownerUserId === DEMO_IDS.labOwnerUser;
    if (status === "COMPLETED" && (isDemoLab || i <= 10 || i % 2 === 0)) {
      const existingAgg = reviewAggByLab.get(lab.uuid) || { sum: 0, count: 0 };
      const rating = isDemoLab
        ? 5
        : existingAgg.count === 0 || i % 6 === 0
        ? 4
        : 5;
      labReviewRows.push([
        sqlStr(makeUuid("b3000001", labReviewRows.length + 1)),
        sqlStr(lab.uuid),
        sqlStr(customer.id),
        sqlStr(orderId),
        rating,
        sqlStr(datasets.community.labReviewComments[i % datasets.community.labReviewComments.length]),
        "'PUBLISHED'",
        sqlTs(Math.max(1, daysAgo - 1)),
        0,
      ]);
      existingAgg.sum += rating;
      existingAgg.count += 1;
      reviewAggByLab.set(lab.uuid, existingAgg);
    }
  }

  // Build 200 Albums (first 2 belong to demo customer)
  const albumTitles = [
    ["Đà Lạt Sương Mù", "Những cuộn phim Portra & Pro 400H chụp quanh đồi thông và hồ Xuân Hương."],
    ["Sài Gòn Đêm & Cà Phê Sáng", "Nhịp sống Quận 1 – Quận 3 qua ống kính 35mm và 50mm."],
    ["Phố Cổ Hà Nội Mùa Thu", "Ánh nắng sớm trên mái ngói phố Hàng Bạc và cầu Long Biên."],
    ["Hội An Chiều Đèn Lồng", "Khoảnh khắc bên sông Hoài với phim slide và CineStill 800T."],
    ["Biển Miền Trung & Đà Nẵng", "Những cuộn Ektar 100 dọc bán đảo Sơn Trà và Hải Vân."],
    ["Mekong Sông Nước Bình Minh", "Chợ nổi Cái Răng và ghe xuồng Cần Thơ."],
  ];
  for (let a = 1; a <= 300; a++) {
    const owner = a <= 2 ? users[0] : users[6 + (a % (users.length - 6))];
    const tpl = albumTitles[(a - 1) % albumTitles.length];
    const vis = a <= 2 ? "PUBLIC_COMMUNITY" : a % 3 === 0 ? "PUBLIC_COMMUNITY" : a % 3 === 1 ? "UNLISTED_LINK" : "PRIVATE";
    albumRows.push([
      sqlStr(makeUuid("d0000001", a)),
      sqlStr(owner.id),
      sqlStr(a <= 6 ? tpl[0] : `${tpl[0]} #${Math.ceil(a / 6)}`),
      sqlStr(tpl[1]),
      sqlStr(vis),
      0,
    ]);
  }

  sqlChunks.push(
    ...buildBatchInserts(
      "bkg_lab_orders",
      ["id", "order_code", "customer_id", "lab_id", "status", "fulfillment_in", "fulfillment_out", "negative_handling_policy", "total_rolls", "subtotal_vnd", "delivery_fee_vnd", "discount_vnd", "total_amount_vnd", "estimated_completion_at", "payment_expires_at", "created_at", "version"],
      labOrderRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "bkg_lab_order_items",
      ["id", "order_id", "service_package_id", "film_stock_id", "package_name_snapshot", "film_format", "process_type", "scan_resolution", "roll_quantity", "unit_price_snapshot_vnd", "push_pull_stops", "special_instructions"],
      labOrderItemRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "wfl_film_rolls",
      ["id", "order_id", "order_item_id", "lab_id", "customer_id", "roll_code", "qr_checkin_token_hash", "film_format", "process_type", "scan_resolution", "push_pull_stops", "status", "is_blank_roll", "checked_in_at", "sla_deadline_at", "completed_at"],
      wflRollRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "wfl_film_roll_status_logs",
      ["id", "film_roll_id", "lab_id", "from_status", "to_status", "changed_by_user_id", "note", "created_at"],
      wflLogRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "wfl_scan_upload_batches",
      ["id", "film_roll_id", "lab_id", "status", "expected_frame_count", "uploaded_frame_count", "s3_prefix", "confirmed_at", "version"],
      wflBatchRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "lab_reviews",
      ["id", "lab_id", "customer_id", "order_id", "rating", "comment", "moderation_status", "created_at", "version"],
      labReviewRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "arc_albums",
      ["id", "owner_user_id", "title", "description", "visibility", "version"],
      albumRows,
      "ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "arc_rolls",
      ["id", "owner_user_id", "album_id", "source_film_roll_id", "source_order_id", "source_lab_id", "film_stock_id", "roll_title", "camera_model", "lens_model", "shot_iso", "shot_date", "process_type", "scan_scanner_model", "contact_sheet_s3_key", "frame_count", "total_size_bytes", "raw_expires_at", "version"],
      arcRollRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "arc_frames",
      ["id", "archive_roll_id", "owner_user_id", "frame_number", "s3_key_original", "s3_key_web", "s3_key_thumb", "width_px", "height_px", "size_bytes", "sha256_checksum", "qc_status", "qc_overall_score", "exif_metadata", "is_favorite", "version"],
      arcFrameRows,
      "ON CONFLICT DO NOTHING"
    )
  );

  // Sync lab avg_rating and review_count strictly from lab_reviews rows
  for (const l of labsMeta) {
    const agg = reviewAggByLab.get(l.uuid) || { sum: 0, count: 0 };
    l.avgRating = agg.count > 0 ? Number((agg.sum / agg.count).toFixed(2)) : 0;
    l.reviewCount = agg.count;
    sqlChunks.push(
      `UPDATE lab_film_labs SET avg_rating = ${l.avgRating.toFixed(2)}, review_count = ${l.reviewCount} WHERE id = ${sqlStr(l.uuid)};`
    );
  }

  summaryCounts.bkg_lab_orders = labOrderRows.length;
  summaryCounts.bkg_lab_order_items = labOrderItemRows.length;
  summaryCounts.wfl_film_rolls = wflRollRows.length;
  summaryCounts.wfl_film_roll_status_logs = wflLogRows.length;
  summaryCounts.wfl_scan_upload_batches = wflBatchRows.length;
  summaryCounts.lab_reviews = labReviewRows.length;
  summaryCounts.arc_albums = albumRows.length;
  summaryCounts.arc_rolls = arcRollRows.length;
  summaryCounts.arc_frames = arcFrameRows.length;

  // 7. Marketplace Listings, Images, Offers, Orders, Seller Reviews
  const models = datasets.marketplaceModels;
  const conditionGrades = ["MINT", "NEAR_MINT", "EXCELLENT", "USER_GOOD", "FOR_PARTS"];
  const mktListingRows = [];
  const mktImageRows = [];
  const listingsMeta = [];
  const totalListings = 650;

  for (let i = 1; i <= totalListings; i++) {
    const model = models[(i - 1) % models.length];
    const listingId = makeUuid("e0000001", i);
    let seller;
    let status;
    if (i <= 576) {
      seller = demoLabOwnerUser;
      status = "PUBLISHED";
    } else if (i === 577 || i === 578) {
      seller = demoCustomerUser;
      status = "PUBLISHED";
    } else if (i === 579 || i === 580) {
      seller = backupCustomer;
      status = "PUBLISHED";
    } else if (i <= 590) {
      seller = demoLabOwnerUser;
      status = i <= 586 ? "SOLD" : "RESERVED";
    } else {
      seller = i <= 610 ? demoSellerUser : syntheticUsers[(i * 3) % syntheticUsers.length];
      status = i <= 625 ? "SOLD" : "RESERVED";
    }
    const addr = i <= 24 ? seller.addr : addresses[(i + 6) % addresses.length];
    const cond = i <= 12 ? "EXCELLENT" : conditionGrades[i % 4];
    const condFactor = cond === "MINT" ? 1.0 : cond === "NEAR_MINT" ? 0.92 : cond === "EXCELLENT" ? 0.85 : 0.72;
    const rawPrice = model.priceMinVnd + (model.priceMaxVnd - model.priceMinVnd) * condFactor;
    const priceVnd = Math.round(rawPrice / 50000) * 50000;
    const batchTag = Math.ceil(i / models.length);
    const title = batchTag === 1 ? `${model.brand} ${model.modelName}` : `${model.brand} ${model.modelName} (${cond === "MINT" ? "Sưu tầm đẹp" : cond === "NEAR_MINT" ? "Đẹp 98%" : "Hoạt động chuẩn"} #${batchTag})`;
    const slug = `${model.slug}-${String(i).padStart(4, "0")}`;
    const hoursAgo =
      i <= 12
        ? i
        : i <= 576
        ? (1 + ((i - 13) % 24)) * 24
        : i <= 580
        ? (15 + (i - 577)) * 24
        : (6 + ((i - 581) % 20)) * 24;

    mktListingRows.push([
      sqlStr(listingId),
      sqlStr(seller.id),
      sqlStr(slug),
      sqlStr(title.slice(0, 250)),
      sqlStr(`${model.descriptionVi} Đã kiểm tra kỹ cơ tốc và thấu kính tại ${addr.districtName}, ${addr.provinceName}.`),
      sqlStr(model.category),
      sqlStr(model.brand),
      sqlStr(model.modelName),
      sqlStr(cond),
      sqlJson(model.technicalSpecs),
      priceVnd.toFixed(2),
      "true",
      i % 2 === 0 ? "true" : "false",
      i % 2 === 0 ? "'Nhận giao lưu máy cơ Nikon/Canon hoặc ống kính ngàm M'" : "NULL",
      sqlStr(addr.provinceCode),
      sqlStr(addr.districtCode),
      sqlStr(status),
      sqlTs(-25),
      "NULL",
      sqlTs(0, hoursAgo),
      0,
    ]);

    model.photoObjectKeys.forEach((key, sIdx) => {
      mktImageRows.push([
        sqlStr(makeUuid("e0100001", mktImageRows.length + 1)),
        sqlStr(listingId),
        sqlStr(key),
        sIdx,
      ]);
    });

    listingsMeta.push({
      id: listingId,
      seller,
      slug,
      title: title.slice(0, 250),
      description: model.descriptionVi,
      category: model.category,
      brand: model.brand,
      modelName: model.modelName,
      conditionGrade: cond,
      priceVnd,
      allowPriceOffer: true,
      allowSwap: i % 2 === 0,
      preferredSwapItems: i % 2 === 0 ? "Nhận giao lưu máy cơ Nikon/Canon hoặc ống kính ngàm M" : null,
      thumbnailKey: model.photoObjectKeys[0],
      provinceCode: addr.provinceCode,
      districtCode: addr.districtCode,
      status,
      hoursAgo,
    });
  }

  sqlChunks.push(
    ...buildBatchInserts(
      "mkt_listings",
      ["id", "seller_user_id", "slug", "title", "description", "category", "brand", "model_name", "condition_grade", "technical_specs", "price_vnd", "allow_price_offer", "allow_swap", "preferred_swap_items", "province_code", "district_code", "status", "expires_at", "deleted_at", "created_at", "version"],
      mktListingRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  sqlChunks.push(
    ...buildBatchInserts(
      "mkt_listing_images",
      ["id", "listing_id", "s3_key", "sort_order"],
      mktImageRows,
      "ON CONFLICT DO NOTHING"
    )
  );
  summaryCounts.mkt_listings = mktListingRows.length;
  summaryCounts.mkt_listing_images = mktImageRows.length;

  const offerStatuses = ["PENDING", "ACCEPTED", "REJECTED", "COUNTERED", "EXPIRED", "CANCELLED"];
  const mktOfferRows = [];
  const mktOrderRows = [];
  const mktOrderItemRows = [];
  const mktReviewRows = [];
  const mktOrdersMeta = [];

  for (let i = 1; i <= 320; i++) {
    let lst;
    let buyer;
    let status;
    if (i <= 2) {
      lst = listingsMeta[11 + i]; // page-2 PUBLISHED listings 12, 13 (labowner@analoghub.vn)
      buyer = demoCustomerUser;
      status = i === 1 ? "ACCEPTED" : "COUNTERED";
    } else if (i === 3) {
      lst = listingsMeta[14];
      buyer = backupCustomer;
      status = "PENDING";
    } else {
      lst = listingsMeta[590 + ((i - 4) % 60)];
      buyer = syntheticUsers[(i * 5 + 1) % syntheticUsers.length];
      status = i <= 30 ? "PENDING" : i <= 100 ? "ACCEPTED" : offerStatuses[i % offerStatuses.length];
    }
    if (buyer.id === lst.seller.id) continue;
    const offeredPrice = Math.round((lst.priceVnd * 0.92) / 50000) * 50000;
    const offerId = makeUuid("e1000001", mktOfferRows.length + 1);
    mktOfferRows.push([
      sqlStr(offerId),
      sqlStr(lst.id),
      sqlStr(buyer.id),
      sqlStr(lst.seller.id),
      "'PRICE'",
      offeredPrice.toFixed(2),
      "NULL",
      "NULL",
      "NULL",
      sqlStr(status),
      sqlTs(-2),
      sqlTs(randInt(1, 15)),
      0,
    ]);
  }

  for (let i = 1; i <= 260; i++) {
    let lst;
    let buyer;
    let status;
    if (i <= 3) {
      lst = listingsMeta[579 + i]; // listingsMeta[580..582] owned by labowner@analoghub.vn
      buyer = demoCustomerUser;
      status = i === 1 ? "DELIVERED_INSPECTING" : i === 2 ? "COMPLETED" : "DISPUTED";
    } else if (i <= 5) {
      lst = listingsMeta[579 + i]; // listingsMeta[583..584] owned by labowner@analoghub.vn
      buyer = backupCustomer;
      status = i === 4 ? "DELIVERED_INSPECTING" : "COMPLETED";
    } else {
      lst = listingsMeta[590 + ((i - 6) % 60)];
      buyer = syntheticUsers[(i * 7 + 2) % syntheticUsers.length];
      status =
        i <= 190
          ? "COMPLETED"
          : i <= 225
          ? "DELIVERED_INSPECTING"
          : i <= 245
          ? "SHIPPED"
          : "DISPUTED";
    }
    if (buyer.id === lst.seller.id) continue;
    const orderId = makeUuid("e2000001", i);
    const orderCode = `AH-MKT-${String(i).padStart(5, "0")}`;
    const shippingFee = 35000;
    const itemTotal = lst.priceVnd;
    const totalPayable = itemTotal + shippingFee;
    const daysAgo = status === "COMPLETED" ? randInt(4, 50) : randInt(0, 3);

    mktOrderRows.push([
      sqlStr(orderId),
      sqlStr(orderCode),
      sqlStr(buyer.id),
      sqlStr(lst.seller.id),
      "NULL",
      "'STANDARD_PURCHASE'",
      itemTotal.toFixed(2),
      shippingFee.toFixed(2),
      totalPayable.toFixed(2),
      sqlStr(status),
      status === "DELIVERED_INSPECTING" ? sqlTs(-2) : "NULL",
      sqlTs(daysAgo),
      0,
    ]);
    mktOrderItemRows.push([
      sqlStr(makeUuid("e2100001", mktOrderItemRows.length + 1)),
      sqlStr(orderId),
      sqlStr(lst.id),
      sqlStr(lst.title),
      itemTotal.toFixed(2),
    ]);
    mktOrdersMeta.push({ id: orderId, code: orderCode, buyer, seller: lst.seller, status, totalPayable, itemTotal, shippingFee, daysAgo, listing: lst });

    if (status === "COMPLETED") {
      mktReviewRows.push([
        sqlStr(makeUuid("e3000001", mktReviewRows.length + 1)),
        sqlStr(orderId),
        sqlStr(buyer.id),
        sqlStr(lst.seller.id),
        i % 9 === 0 ? 4 : 5,
        "true",
        sqlStr(datasets.community.sellerReviewComments[i % datasets.community.sellerReviewComments.length]),
        sqlTs(Math.max(1, daysAgo - 2)),
        0,
      ]);
    }
  }

  sqlChunks.push(...buildBatchInserts("mkt_offers", ["id", "listing_id", "buyer_user_id", "seller_user_id", "offer_type", "offered_price_vnd", "swap_offered_listing_id", "swap_item_description", "cash_topup_vnd", "status", "expires_at", "created_at", "version"], mktOfferRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("mkt_orders", ["id", "order_code", "buyer_user_id", "seller_user_id", "accepted_offer_id", "order_type", "item_total_vnd", "shipping_fee_vnd", "total_payable_vnd", "status", "inspection_deadline_at", "created_at", "version"], mktOrderRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("mkt_order_items", ["id", "market_order_id", "listing_id", "title_snapshot", "agreed_price_vnd"], mktOrderItemRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("mkt_seller_reviews", ["id", "market_order_id", "reviewer_user_id", "seller_user_id", "rating", "item_as_described", "comment", "created_at", "version"], mktReviewRows, "ON CONFLICT DO NOTHING"));

  summaryCounts.mkt_offers = mktOfferRows.length;
  summaryCounts.mkt_orders = mktOrderRows.length;
  summaryCounts.mkt_order_items = mktOrderItemRows.length;
  summaryCounts.mkt_seller_reviews = mktReviewRows.length;

  // 8. Payments, Escrow Holds, Double-Entry Ledger, Refunds, Payouts, Webhooks
  const txnRows = [];
  const escrowRows = [];
  const ledgerRows = [];
  const refundRows = [];
  const payoutRows = [];
  const payWebhookRows = [];
  const allPaidOrders = [];

  for (const lo of labOrdersMeta.slice(0, 320)) {
    const txnId = makeUuid("a6000001", txnRows.length + 1);
    const escrowId = makeUuid("a7000001", escrowRows.length + 1);
    const fee = Math.round(lo.totalAmount * 0.05 * 100) / 100;
    const net = Math.round((lo.totalAmount - fee) * 100) / 100;
    const settled = lo.status === "COMPLETED";
    const disputed = lo.status === "DISPUTED";

    txnRows.push([
      sqlStr(txnId),
      sqlStr(`TXN-LAB-${String(txnRows.length + 1).padStart(5, "0")}`),
      sqlStr(lo.customer.id),
      "'LAB_ORDER'",
      sqlStr(lo.id),
      txnRows.length % 2 === 0 ? "'VNPAY'" : "'INTERNAL_WALLET'",
      sqlStr(`VNP${100000 + txnRows.length}`),
      lo.totalAmount.toFixed(2),
      "'SUCCEEDED'",
      sqlTs(lo.daysAgo - 1),
      sqlTs(lo.daysAgo),
      0,
    ]);
    escrowRows.push([
      sqlStr(escrowId),
      sqlStr(txnId),
      "'LAB_ORDER'",
      sqlStr(lo.id),
      sqlStr(lo.customer.id),
      sqlStr(lo.lab.ownerUserId),
      lo.totalAmount.toFixed(2),
      "0.00",
      fee.toFixed(2),
      net.toFixed(2),
      disputed ? "'FROZEN_BY_DISPUTE'" : settled ? "'RELEASED_TO_PAYEE'" : "'HELD'",
      settled ? "NULL" : sqlTs(-2),
      settled ? sqlTs(Math.max(0, lo.daysAgo - 1)) : "NULL",
      0,
    ]);

    // Balanced double-entry journal group
    const jgId = makeUuid("a8000001", txnRows.length);
    const payerW = walletIdByUserId.get(lo.customer.id);
    const payeeW = walletIdByUserId.get(lo.lab.ownerUserId);
    ledgerRows.push([
      sqlStr(makeUuid("a8100001", ledgerRows.length + 1)),
      sqlStr(jgId),
      sqlStr(payerW),
      sqlStr(txnId),
      "'DEBIT'",
      "'ESCROW_IN'",
      lo.totalAmount.toFixed(2),
      "1000000.00",
      "'LAB_ORDER'",
      sqlStr(lo.id),
      sqlTs(lo.daysAgo),
    ]);
    ledgerRows.push([
      sqlStr(makeUuid("a8100001", ledgerRows.length + 1)),
      sqlStr(jgId),
      sqlStr(payeeW),
      sqlStr(txnId),
      "'CREDIT'",
      settled ? "'ESCROW_RELEASE'" : "'ESCROW_IN'",
      lo.totalAmount.toFixed(2),
      "2500000.00",
      "'LAB_ORDER'",
      sqlStr(lo.id),
      sqlTs(lo.daysAgo),
    ]);

    allPaidOrders.push({ type: "LAB_ORDER", id: lo.id, code: lo.code, payerId: lo.customer.id, payeeId: lo.lab.ownerUserId, amount: lo.totalAmount, status: lo.status });
  }

  for (const mo of mktOrdersMeta) {
    const txnId = makeUuid("a6000001", txnRows.length + 1);
    const escrowId = makeUuid("a7000001", escrowRows.length + 1);
    const fee = Math.round(mo.totalPayable * 0.05 * 100) / 100;
    const net = Math.round((mo.totalPayable - fee) * 100) / 100;
    const settled = mo.status === "COMPLETED";
    const disputed = mo.status === "DISPUTED";

    txnRows.push([
      sqlStr(txnId),
      sqlStr(`TXN-MKT-${String(txnRows.length + 1).padStart(5, "0")}`),
      sqlStr(mo.buyer.id),
      "'MARKETPLACE_ORDER'",
      sqlStr(mo.id),
      "'VNPAY'",
      sqlStr(`VNP${200000 + txnRows.length}`),
      mo.totalPayable.toFixed(2),
      "'SUCCEEDED'",
      sqlTs(mo.daysAgo - 1),
      sqlTs(mo.daysAgo),
      0,
    ]);
    escrowRows.push([
      sqlStr(escrowId),
      sqlStr(txnId),
      "'MARKETPLACE_ORDER'",
      sqlStr(mo.id),
      sqlStr(mo.buyer.id),
      sqlStr(mo.seller.id),
      mo.totalPayable.toFixed(2),
      "0.00",
      fee.toFixed(2),
      net.toFixed(2),
      disputed ? "'FROZEN_BY_DISPUTE'" : settled ? "'RELEASED_TO_PAYEE'" : "'HELD'",
      settled ? "NULL" : sqlTs(-3),
      settled ? sqlTs(Math.max(0, mo.daysAgo - 2)) : "NULL",
      0,
    ]);

    const jgId = makeUuid("a8000001", txnRows.length);
    ledgerRows.push([
      sqlStr(makeUuid("a8100001", ledgerRows.length + 1)),
      sqlStr(jgId),
      sqlStr(walletIdByUserId.get(mo.buyer.id)),
      sqlStr(txnId),
      "'DEBIT'",
      "'ESCROW_IN'",
      mo.totalPayable.toFixed(2),
      "3000000.00",
      "'MARKETPLACE_ORDER'",
      sqlStr(mo.id),
      sqlTs(mo.daysAgo),
    ]);
    ledgerRows.push([
      sqlStr(makeUuid("a8100001", ledgerRows.length + 1)),
      sqlStr(jgId),
      sqlStr(walletIdByUserId.get(mo.seller.id)),
      sqlStr(txnId),
      "'CREDIT'",
      settled ? "'ESCROW_RELEASE'" : "'ESCROW_IN'",
      mo.totalPayable.toFixed(2),
      "8000000.00",
      "'MARKETPLACE_ORDER'",
      sqlStr(mo.id),
      sqlTs(mo.daysAgo),
    ]);

    allPaidOrders.push({ type: "MARKETPLACE_ORDER", id: mo.id, code: mo.code, payerId: mo.buyer.id, payeeId: mo.seller.id, amount: mo.totalPayable, status: mo.status });
  }

  for (let i = 0; i < 40; i++) {
    const escId = makeUuid("a7000001", i + 1);
    refundRows.push([
      sqlStr(makeUuid("a8200001", i + 1)),
      sqlStr(escId),
      "'Hoàn phí scan do cuộn phim trắng (blank roll) theo cam kết AnalogHub'",
      "45000.00",
      i < 10 ? "'PENDING'" : "'PROCESSED'",
      i < 10 ? "NULL" : sqlTs(randInt(1, 15)),
      0,
    ]);
  }
  const bankCodes = ["VCB", "TCB", "ACB", "MB", "BIDV", "VPB"];
  for (let i = 0; i < 60; i++) {
    const isDemoPayout = i === 0;
    const owner = isDemoPayout
      ? demoLabOwnerUser
      : nonDemoLabOwners[i % nonDemoLabOwners.length];
    payoutRows.push([
      sqlStr(makeUuid("a8300001", i + 1)),
      sqlStr(walletIdByUserId.get(owner.id)),
      sqlStr(owner.id),
      isDemoPayout ? "1500000.00" : (500000 + (i % 8) * 350000).toFixed(2),
      sqlStr(isDemoPayout ? "VCB" : bankCodes[i % bankCodes.length]),
      sqlStr(isDemoPayout ? "0071001234567" : `19030000${String(1000 + i)}`),
      sqlStr(isDemoPayout ? "LE HOANG NAM" : owner.name.toUpperCase()),
      i < 15 ? "'PENDING_APPROVAL'" : "'COMPLETED'",
      i < 15 ? "NULL" : sqlStr(`FT2612${String(100000 + i)}`),
      i < 15 ? "NULL" : sqlTs(randInt(1, 20)),
      isDemoPayout ? sqlTs(0, 1) : sqlTs(randInt(1, 20)),
      0,
    ]);
  }
  for (let i = 0; i < 500; i++) {
    payWebhookRows.push([
      sqlStr(makeUuid("a8400001", i + 1)),
      "'VNPAY'",
      sqlStr(`vnpay-ipn-seed-${String(i + 1).padStart(5, "0")}`),
      sqlJson({ vnp_ResponseCode: "00", vnp_Amount: 15000000, vnp_TxnRef: `TXN-${i + 1}` }),
      "true",
      "'PROCESSED'",
      "NULL",
      sqlTs(randInt(1, 45)),
    ]);
  }

  sqlChunks.push(...buildBatchInserts("pay_transactions", ["id", "txn_code", "payer_user_id", "payment_purpose", "reference_id", "gateway_provider", "gateway_txn_no", "amount_vnd", "status", "expires_at", "paid_at", "version"], txnRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("pay_escrow_holds", ["id", "payment_txn_id", "reference_type", "reference_id", "payer_user_id", "payee_user_id", "gross_amount_vnd", "refunded_amount_vnd", "commission_fee_vnd", "net_payout_amount_vnd", "status", "auto_release_at", "settled_at", "version"], escrowRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("pay_wallet_ledger_entries", ["id", "journal_group_id", "wallet_id", "payment_txn_id", "entry_direction", "entry_type", "amount_vnd", "balance_after_vnd", "reference_type", "reference_id", "created_at"], ledgerRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("pay_refund_requests", ["id", "escrow_id", "refund_reason", "refund_amount_vnd", "status", "processed_at", "version"], refundRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("pay_payout_requests", ["id", "wallet_id", "requester_user_id", "amount_vnd", "bank_code", "bank_account_no", "bank_account_name", "status", "bank_transfer_ref", "completed_at", "created_at", "version"], payoutRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("pay_webhook_logs", ["id", "provider", "event_idempotency_key", "raw_payload", "signature_valid", "processing_status", "error_message", "received_at"], payWebhookRows, "ON CONFLICT DO NOTHING"));

  summaryCounts.pay_transactions = txnRows.length;
  summaryCounts.pay_escrow_holds = escrowRows.length;
  summaryCounts.pay_wallet_ledger_entries = ledgerRows.length;
  summaryCounts.pay_refund_requests = refundRows.length;
  summaryCounts.pay_payout_requests = payoutRows.length;
  summaryCounts.pay_webhook_logs = payWebhookRows.length;

  // 9. Delivery Tasks + Interpolated Real GPS Tracking Logs + Webhooks
  const drivers = users.filter((u) => u.roles.includes("DELIVERY_PARTNER"));
  const pods = datasets.opsMedia.pods;
  const dlvTaskRows = [];
  const dlvLogRows = [];
  const dlvWebhookRows = [];
  const dlvProviders = ["AHAMOVE", "LALAMOVE", "INTERNAL_DRIVER"];

  for (let i = 1; i <= 420; i++) {
    const isLab = i <= 200;
    const refObj = isLab ? labOrdersMeta[i - 1] : mktOrdersMeta[(i - 201) % mktOrdersMeta.length];
    const driver = i <= 20 ? users.find((u) => u.id === DEMO_IDS.shipperUser) : drivers[i % drivers.length];
    const taskId = makeUuid("70500000", i);

    const pickupObj = isLab
      ? { name: refObj.customer.name, phone: refObj.customer.phone, address: refObj.customer.addr.fullAddress, lat: refObj.customer.addr.latitude, lon: refObj.customer.addr.longitude }
      : { name: refObj.seller.name, phone: refObj.seller.phone, address: refObj.seller.addr.fullAddress, lat: refObj.seller.addr.latitude, lon: refObj.seller.addr.longitude };
    const dropoffObj = isLab
      ? { name: refObj.lab.name, phone: refObj.lab.phone, address: refObj.lab.fullAddress, lat: refObj.lab.latitude, lon: refObj.lab.longitude }
      : { name: refObj.buyer.name, phone: refObj.buyer.phone, address: refObj.buyer.addr.fullAddress, lat: refObj.buyer.addr.latitude, lon: refObj.buyer.addr.longitude };

    const status = i <= 320 ? "DELIVERED" : i <= 375 ? "IN_TRANSIT" : i <= 400 ? "PICKED_UP" : "DRIVER_ASSIGNED";
    const podKey = status === "DELIVERED" ? pods[(i - 1) % pods.length].objectKey : null;
    const provider = i <= 40 ? "INTERNAL_DRIVER" : dlvProviders[i % dlvProviders.length];

    dlvTaskRows.push([
      sqlStr(taskId),
      sqlStr(isLab ? "LAB_ORDER" : "MARKETPLACE_ORDER"),
      sqlStr(refObj.id),
      sqlStr(isLab ? "PICKUP_TO_LAB" : "C2C_SHIPPING"),
      sqlStr(provider),
      sqlStr(`DLV-VN-${String(i).padStart(5, "0")}`),
      sqlStr(driver.id),
      sqlJson({ name: pickupObj.name, phone: pickupObj.phone, address: pickupObj.address }),
      sqlJson({ name: dropoffObj.name, phone: dropoffObj.phone, address: dropoffObj.address }),
      (isLab ? 30000 : 35000).toFixed(2),
      sqlStr(status),
      sqlStr(podKey),
      sqlTs(refObj.daysAgo - 1),
      sqlTs(refObj.daysAgo),
      0,
    ]);

    const steps = status === "DELIVERED" ? ["DRIVER_ASSIGNED", "PICKED_UP", "IN_TRANSIT", "DELIVERED"] : ["DRIVER_ASSIGNED", status];
    for (let s = 0; s < steps.length; s++) {
      const frac = steps.length === 1 ? 0.15 : s / (steps.length - 1);
      const lat = Number((pickupObj.lat + (dropoffObj.lat - pickupObj.lat) * frac).toFixed(6));
      const lon = Number((pickupObj.lon + (dropoffObj.lon - pickupObj.lon) * frac).toFixed(6));
      dlvLogRows.push([
        sqlStr(makeUuid("70580000", dlvLogRows.length + 1)),
        sqlStr(taskId),
        sqlStr(steps[s]),
        lat,
        lon,
        sqlStr(`Cập nhật trạng thái ${steps[s]} qua ứng dụng tài xế`),
        sqlTs(refObj.daysAgo, s * 2),
      ]);
    }
    if (i <= 100) {
      dlvWebhookRows.push([
        sqlStr(makeUuid("70590000", i)),
        sqlStr(provider === "INTERNAL_DRIVER" ? "AHAMOVE" : provider),
        sqlStr(`dlv-evt-${String(i).padStart(5, "0")}`),
        sqlJson({ taskId, status, timestamp: new Date().toISOString() }),
        "'PROCESSED'",
        sqlTs(refObj.daysAgo),
      ]);
    }
  }
  sqlChunks.push(...buildBatchInserts("dlv_tasks", ["id", "reference_type", "reference_id", "direction", "provider", "external_tracking_id", "assigned_driver_user_id", "pickup_contact_address", "dropoff_contact_address", "shipping_fee_vnd", "status", "proof_of_delivery_s3_key", "pickup_deadline_at", "created_at", "version"], dlvTaskRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("dlv_tracking_logs", ["id", "delivery_task_id", "status", "latitude", "longitude", "note", "logged_at"], dlvLogRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("dlv_webhook_logs", ["id", "provider", "webhook_event_id", "raw_payload", "processing_status", "received_at"], dlvWebhookRows, "ON CONFLICT DO NOTHING"));

  summaryCounts.dlv_tasks = dlvTaskRows.length;
  summaryCounts.dlv_tracking_logs = dlvLogRows.length;
  summaryCounts.dlv_webhook_logs = dlvWebhookRows.length;

  // 10. Messaging Conversations, Participants, Messages (TEXT, IMAGE, OFFER_CARD, SYSTEM_NOTICE)
  const convRows = [];
  const partRows = [];
  const msgRows = [];
  const nonDemoLabOrders = labOrdersMeta.filter((o) => o.lab.ownerUserId !== DEMO_IDS.labOwnerUser);
  for (let i = 1; i <= 240; i++) {
    const isMarket = i % 2 === 1;
    const convId = makeUuid("f0000001", i);
    let lst;
    let lo;
    let u1;
    let u2;
    if (i <= 4) {
      u1 = demoCustomerUser;
      u2 = demoLabOwnerUser;
      lst = i === 1 ? listingsMeta[12] : listingsMeta[13];
      lo = i === 2 ? labOrdersMeta[6] : labOrdersMeta[8];
    } else if (i <= 6) {
      u1 = backupCustomer;
      u2 = demoLabOwnerUser;
      lst = listingsMeta[14];
      lo = labOrdersMeta[12];
    } else {
      lst = listingsMeta[590 + ((i - 7) % 60)];
      lo = nonDemoLabOrders[(i - 7) % nonDemoLabOrders.length];
      u1 = isMarket ? syntheticUsers[i % syntheticUsers.length] : lo.customer;
      u2 = isMarket ? lst.seller : users.find((u) => u.id === lo.lab.ownerUserId);
    }
    if (u1.id === u2.id) continue;

    convRows.push([
      sqlStr(convId),
      sqlStr(isMarket ? "MARKET_LISTING" : "LAB_ORDER"),
      sqlStr(isMarket ? lst.id : lo.id),
      sqlTs(0, 1),
      0,
    ]);
    partRows.push([sqlStr(makeUuid("f0100001", partRows.length + 1)), sqlStr(convId), sqlStr(u1.id), sqlTs(0, 2), 0]);
    partRows.push([sqlStr(makeUuid("f0100001", partRows.length + 1)), sqlStr(convId), sqlStr(u2.id), sqlTs(1), i <= 4 ? 1 : 0]);

    msgRows.push([
      sqlStr(makeUuid("f0200001", msgRows.length + 1)),
      sqlStr(convId),
      sqlStr(u1.id),
      "'TEXT'",
      sqlStr(isMarket ? `Chào bạn, chiếc ${lst.brand} ${lst.modelName} còn hoạt động chuẩn cơ tốc chứ ạ?` : `Chào lab, mình đã gửi cuộn phim đơn ${lo.code} qua đối tác vận chuyển rồi ạ.`),
      "'{}'::jsonb",
      sqlTs(1, 3),
    ]);
    msgRows.push([
      sqlStr(makeUuid("f0200001", msgRows.length + 1)),
      sqlStr(convId),
      sqlStr(u2.id),
      "'IMAGE'",
      sqlStr(isMarket ? "Gửi bạn ảnh thực tế góc máy và buồng phim bên trong nhé." : "Lab đã nhận cuộn phim và check-in vào mẻ tráng hôm nay rồi bạn nhé."),
      sqlJson({ attachments: [{ s3Key: isMarket ? lst.thumbnailKey : lo.lab.coverObjectKey }] }),
      sqlTs(0, 2),
    ]);
    if (isMarket && i % 3 === 0) {
      msgRows.push([
        sqlStr(makeUuid("f0200001", msgRows.length + 1)),
        sqlStr(convId),
        sqlStr(u1.id),
        "'OFFER_CARD'",
        sqlStr(`Đề nghị mua ${lst.brand} ${lst.modelName} với giá ${(lst.priceVnd * 0.92).toLocaleString("vi-VN")} ₫`),
        sqlJson({ offerType: "PRICE", offeredPriceVnd: Math.round(lst.priceVnd * 0.92), listingId: lst.id }),
        sqlTs(0, 1),
      ]);
    }
  }
  sqlChunks.push(...buildBatchInserts("msg_conversations", ["id", "context_type", "context_reference_id", "last_message_at", "version"], convRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("msg_participants", ["id", "conversation_id", "user_id", "last_read_at", "unread_count"], partRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("msg_messages", ["id", "conversation_id", "sender_user_id", "message_type", "content", "metadata_payload", "created_at"], msgRows, "ON CONFLICT DO NOTHING"));
  summaryCounts.msg_conversations = convRows.length;
  summaryCounts.msg_participants = partRows.length;
  summaryCounts.msg_messages = msgRows.length;

  // 11. Community: Expert Articles, Discussion Posts, Workshops, Registrations, Comments, Reactions, Reports
  const experts = users.filter((u) => u.roles.includes("EXPERT"));
  const articleRows = datasets.community.articles.map((art, idx) => {
    const author = demoExpertUser;
    return [
      sqlStr(makeUuid("f1000001", idx + 1)),
      sqlStr(author.id),
      sqlStr(art.slug),
      sqlStr(art.title),
      sqlStr(art.contentMarkdown.replace(/\{\{STORAGE_PUBLIC_BASE_URL\}\}/g, baseUrl)),
      sqlStr(art.category),
      "'PUBLISHED'",
      "true",
      "NULL",
      sqlTs(idx + 1),
      0,
    ];
  });
  sqlChunks.push(...buildBatchInserts("com_expert_articles", ["id", "author_expert_id", "slug", "title", "content_markdown", "category", "status", "approved_for_rag", "deleted_at", "created_at", "version"], articleRows, "ON CONFLICT DO NOTHING"));
  summaryCounts.com_expert_articles = articleRows.length;

  const discRows = [];
  const commentRows = [];
  const reactionRows = [];

  const articleCommentTemplates = [
    "Bài viết giải thích rất rõ ràng, đặc biệt phần kiểm soát nhiệt độ và thời gian ngâm thuốc thực tế.",
    "Mình đã áp dụng đúng thông số này cho cuộn vừa rồi và màu da ra rất ổn định, cảm ơn chuyên gia!",
    "Thông tin về độ phơi sáng và dải tương phản cực kỳ hữu ích cho người mới chuyển sang chụp khổ 120.",
    "Rất thích cách phân tích chi tiết ưu nhược điểm giữa các loại hóa chất và máy scan Noritsu/Frontier.",
  ];
  for (let idx = 0; idx < datasets.community.articles.length; idx++) {
    const artId = makeUuid("f1000001", idx + 1);
    for (let c = 0; c < 2; c++) {
      const cmtUser = users[(idx * 5 + c * 3 + 1) % users.length];
      commentRows.push([
        sqlStr(makeUuid("f3200001", idx * 2 + c + 1)),
        "'EXPERT_ARTICLE'",
        sqlStr(artId),
        "NULL",
        sqlStr(cmtUser.id),
        sqlStr(articleCommentTemplates[(idx + c) % articleCommentTemplates.length]),
        sqlTs(randInt(1, 25)),
        0,
      ]);
    }
    const rxTypes = ["LIKE", "LIKE", "LIKE", "BOOKMARK", "HELPFUL"];
    for (let r = 0; r < rxTypes.length; r++) {
      const rxUser = users[(idx * 11 + r * 7 + 2) % users.length];
      reactionRows.push([
        sqlStr(makeUuid("f3300001", idx * rxTypes.length + r + 1)),
        "'EXPERT_ARTICLE'",
        sqlStr(artId),
        sqlStr(rxUser.id),
        sqlStr(rxTypes[r]),
        sqlTs(randInt(1, 20)),
      ]);
    }
  }
  const baseDiscs = datasets.community.discussions;
  for (let i = 1; i <= 220; i++) {
    const tpl = baseDiscs[(i - 1) % baseDiscs.length];
    const discId = makeUuid("f2000001", i);
    const author =
      i <= 4
        ? demoCustomerUser
        : i <= 6
        ? backupCustomer
        : syntheticUsers[(i * 3) % syntheticUsers.length];
    const daysAgo = i <= 6 ? i - 1 : randInt(7, 45);
    const frameId = tpl.postType === "PHOTO_SHOWCASE" ? makeUuid("d2000001", ((i - 1) % arcFrameRows.length) + 1) : null;
    const title = i <= baseDiscs.length ? tpl.title : `${tpl.title} [Trao đổi #${Math.ceil(i / baseDiscs.length)}]`;
    const cmtId = makeUuid("f3000001", commentRows.length + 1);
    const ansAuthor = i <= 6 ? demoExpertUser : experts[i % experts.length];

    commentRows.push([
      sqlStr(cmtId),
      "'DISCUSSION_POST'",
      sqlStr(discId),
      "NULL",
      sqlStr(ansAuthor.id),
      sqlStr(tpl.acceptedAnswer),
      sqlTs(randInt(1, 20)),
      0,
    ]);
    // Reply comment
    if (i % 2 === 0) {
      commentRows.push([
        sqlStr(makeUuid("f3000001", commentRows.length + 1)),
        "'DISCUSSION_POST'",
        sqlStr(discId),
        sqlStr(cmtId),
        sqlStr(author.id),
        "'Cảm ơn chia sẻ chi tiết của anh, mình đã áp dụng thử và ra kết quả rất ổn định!'",
        sqlTs(randInt(0, 10)),
        0,
      ]);
    }

    discRows.push([
      sqlStr(discId),
      sqlStr(author.id),
      sqlStr(tpl.postType),
      sqlStr(title.slice(0, 250)),
      sqlStr(tpl.bodyMarkdown),
      sqlStr(frameId),
      tpl.postType === "QUESTION_QA" ? sqlStr(cmtId) : "NULL",
      "'APPROVED'",
      "NULL",
      sqlTs(daysAgo),
      0,
    ]);

    for (let rx = 0; rx < 3; rx++) {
      const rxUser = users[(i * 7 + rx) % users.length];
      reactionRows.push([
        sqlStr(makeUuid("f3100001", reactionRows.length + 1)),
        "'DISCUSSION_POST'",
        sqlStr(discId),
        sqlStr(rxUser.id),
        rx === 0 ? "'LIKE'" : rx === 1 ? "'HELPFUL'" : "'BOOKMARK'",
        sqlTs(randInt(0, 15)),
      ]);
    }
  }

  const wsRows = [];
  const wsRegRows = [];
  for (let i = 0; i < datasets.community.workshops.length; i++) {
    const ws = datasets.community.workshops[i];
    const wsId = makeUuid("f4000001", i + 1);
    const org = demoExpertUser;
    const regCount = Math.min(ws.maxParticipants - 2, 4 + (i % 7));
    const startOffsetDays = -(3 + i); // monotonically upcoming so WS-01..03 always lead

    wsRows.push([
      sqlStr(wsId),
      sqlStr(org.id),
      sqlStr(ws.workshopType),
      sqlStr(ws.title),
      sqlStr(ws.description),
      sqlStr(ws.locationAddress),
      sqlTs(startOffsetDays, -9),
      sqlTs(startOffsetDays, -12),
      ws.maxParticipants,
      regCount,
      ws.ticketPriceVnd.toFixed(2),
      "'OPEN'",
      sqlTs(i + 1),
      0,
    ]);

    for (let r = 0; r < regCount; r++) {
      const regUser =
        r === 0 && i < 3
          ? demoCustomerUser
          : r === 1 && i < 3
          ? backupCustomer
          : syntheticUsers[(i * 9 + r) % syntheticUsers.length];
      wsRegRows.push([
        sqlStr(makeUuid("f4100001", wsRegRows.length + 1)),
        sqlStr(wsId),
        sqlStr(regUser.id),
        "'CONFIRMED'",
        sqlStr(`WS-${String(i + 1).padStart(2, "0")}-${String(r + 1).padStart(3, "0")}`),
        "NULL",
        0,
      ]);
    }
  }

  const reportRows = [];
  for (let i = 1; i <= 25; i++) {
    reportRows.push([
      sqlStr(makeUuid("f5000001", i)),
      sqlStr(users[6 + i].id),
      "'DISCUSSION_POST'",
      sqlStr(makeUuid("f2000001", i)),
      "'SPAM_OR_OFFTOPIC'",
      "'Nội dung cần kiểm tra lại quy định đăng bài cộng đồng.'",
      i <= 8 ? "'PENDING'" : "'RESOLVED'",
      0,
    ]);
  }

  sqlChunks.push(...buildBatchInserts("com_discussion_posts", ["id", "author_user_id", "post_type", "title", "body_markdown", "attached_archive_frame_id", "accepted_answer_comment_id", "moderation_status", "deleted_at", "created_at", "version"], discRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("com_comments", ["id", "target_type", "target_id", "parent_comment_id", "author_user_id", "content", "created_at", "version"], commentRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("com_reactions", ["id", "target_type", "target_id", "user_id", "reaction_type", "created_at"], reactionRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("com_workshops", ["id", "organizer_user_id", "workshop_type", "title", "description", "location_address", "start_time", "end_time", "max_participants", "current_participants", "ticket_price_vnd", "status", "created_at", "version"], wsRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("com_workshop_registrations", ["id", "workshop_id", "user_id", "status", "checkin_code", "checked_in_at", "version"], wsRegRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("com_content_reports", ["id", "reporter_user_id", "target_type", "target_id", "reason", "details", "status", "version"], reportRows, "ON CONFLICT DO NOTHING"));

  summaryCounts.com_discussion_posts = discRows.length;
  summaryCounts.com_comments = commentRows.length;
  summaryCounts.com_reactions = reactionRows.length;
  summaryCounts.com_workshops = wsRows.length;
  summaryCounts.com_workshop_registrations = wsRegRows.length;
  summaryCounts.com_content_reports = reportRows.length;

  // 12. Notifications, Device Tokens, Preferences
  const ntfRows = [];
  const tokenRows = [];
  const prefRows = [];
  for (let i = 0; i < 500; i++) {
    const u = i < 6 ? users[0] : users[i % users.length];
    ntfRows.push([
      sqlStr(makeUuid("70700000", i + 1)),
      sqlStr(u.id),
      "NULL",
      i % 3 === 0 ? "'ARCHIVE_ROLL_READY'" : i % 3 === 1 ? "'LAB_ROLL_DEVELOPING'" : "'NEW_OFFER_RECEIVED'",
      sqlStr(i % 3 === 0 ? "Ảnh scan đã sẵn sàng trong Kho số" : i % 3 === 1 ? "Cuộn phim của bạn đang được xử lý tại Lab" : "Có đề nghị giá mới trên Chợ C2C"),
      sqlStr("Hệ thống AnalogHub đã cập nhật tiến độ xử lý mới nhất cho đơn hàng của bạn."),
      sqlJson({ orderId: labOrdersMeta[i % labOrdersMeta.length].id }),
      i % 2 === 0 ? "true" : "false",
      i % 2 === 0 ? sqlTs(1) : "NULL",
      sqlTs(randInt(0, 14)),
    ]);
    tokenRows.push([
      sqlStr(makeUuid("70710000", i + 1)),
      sqlStr(u.id),
      sqlStr(`fcm-analoghub-seed-${String(i + 1).padStart(4, "0")}`),
      i % 2 === 0 ? "'WEB'" : "'ANDROID'",
      "true",
    ]);
    prefRows.push([
      sqlStr(makeUuid("70720000", i + 1)),
      sqlStr(u.id),
      "true",
      "true",
      "true",
      "'[]'::jsonb",
      0,
    ]);
  }
  sqlChunks.push(...buildBatchInserts("ntf_notifications", ["id", "recipient_user_id", "source_event_id", "notification_type", "title", "body", "action_payload", "is_read", "read_at", "created_at"], ntfRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("ntf_device_tokens", ["id", "user_id", "device_token", "platform", "is_active"], tokenRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("ntf_preferences", ["id", "user_id", "in_app_enabled", "email_enabled", "push_enabled", "muted_categories", "version"], prefRows, "ON CONFLICT DO NOTHING"));
  summaryCounts.ntf_notifications = ntfRows.length;
  summaryCounts.ntf_device_tokens = tokenRows.length;
  summaryCounts.ntf_preferences = prefRows.length;

  // 13. AI Assistant Tables (768d embeddings, interactions, chat, real CV QC reports, RBL eval)
  const knowledgeRows = datasets.community.articles.map((art, idx) => {
    const vec = ollamaEmbeddings.knowledge[art.id];
    return [
      sqlStr(makeUuid("70800000", idx + 1)),
      sqlStr(`${art.title}\n\n${art.contentMarkdown.replace(/!\[[^\]]*\]\([^)]*\)/g, "").trim()}`),
      sqlJson({ sourceType: "EXPERT_ARTICLE", articleId: makeUuid("f1000001", idx + 1), category: art.category, articleSlug: art.slug }),
      vec ? vectorLiteralFromArray(vec) : makeNormalizedVectorLiteral(700000 + idx),
      sqlTs(randInt(1, 30)),
    ];
  });
  const labEmbedRows = labsMeta.map((l, idx) => {
    const vec = ollamaEmbeddings.labs[l.uuid];
    return [
      sqlStr(makeUuid("70810000", idx + 1)),
      sqlStr(l.uuid),
      sqlStr(`${l.name} - ${l.fullAddress}. Quy trình: ${l.supportedProcesses.join(", ")}. Máy scan: ${l.scannerModels.join(", ")}. ${l.bio}`),
      vec ? vectorLiteralFromArray(vec) : makeNormalizedVectorLiteral(710000 + idx),
      sqlTs(randInt(0, 10)),
    ];
  });
  const listingEmbedRows = listingsMeta.map((m, idx) => {
    const vec = ollamaEmbeddings.listings[m.id];
    return [
      sqlStr(makeUuid("70820000", idx + 1)),
      sqlStr(m.id),
      sqlStr(`${m.title} (${m.category}, ${m.brand} ${m.modelName}, tình trạng ${m.conditionGrade}). ${m.description}`),
      vec ? vectorLiteralFromArray(vec) : makeNormalizedVectorLiteral(720000 + idx),
      sqlTs(randInt(0, 10)),
    ];
  });
  const interactionRows = [];
  for (let i = 1; i <= 1000; i++) {
    interactionRows.push([
      sqlStr(makeUuid("70830000", i)),
      sqlStr(users[i % 120].id),
      sqlStr(activeLabs[i % activeLabs.length].uuid),
      sqlStr(pick(["VIEW", "CHAT", "ORDER", "REVIEW"])),
      (0.4 + (i % 6) * 0.1).toFixed(2),
      sqlTs(randInt(1, 30)),
    ]);
  }
  const chatSessionRows = [];
  const chatMsgRows = [];
  const aiUsageRows = [];
  const qaPairs = datasets.community.aiQaPairs;
  for (let i = 1; i <= 40; i++) {
    const sessId = makeUuid("70840000", i);
    const u = i <= 3 ? users[0] : users[6 + (i % 80)];
    const qa = qaPairs[(i - 1) % qaPairs.length];
    chatSessionRows.push([sqlStr(sessId), sqlStr(u.id), "'ACTIVE'", sqlTs(randInt(1, 15)), sqlTs(0)]);
    chatMsgRows.push([sqlStr(makeUuid("70850000", chatMsgRows.length + 1)), sqlStr(sessId), "'USER'", sqlStr(qa.q), 48, sqlTs(1)]);
    chatMsgRows.push([sqlStr(makeUuid("70850000", chatMsgRows.length + 1)), sqlStr(sessId), "'ASSISTANT'", sqlStr(qa.a), 165, sqlTs(1)]);
    aiUsageRows.push([sqlStr(makeUuid("70870000", i)), sqlStr(u.id), "'RAG_CHAT'", 240, 165, 405, sqlTs(randInt(1, 20))]);
  }
  const rblRunRows = [];
  const rblSampleRows = [];
  for (let i = 1; i <= 10; i++) {
    const runId = makeUuid("70880000", i);
    rblRunRows.push([
      sqlStr(runId),
      sqlStr(`analoghub-rag-v1.${i % 3}`),
      sqlJson({ accuracy: Number((0.88 + (i % 8) * 0.01).toFixed(2)), latency_ms: 135 + i * 7, recall_at_5: 0.92 }),
      sqlTs(randInt(1, 30)),
    ]);
    for (let s = 0; s < 4; s++) {
      const qa = qaPairs[(i + s) % qaPairs.length];
      rblSampleRows.push([
        sqlStr(makeUuid("70890000", rblSampleRows.length + 1)),
        sqlStr(runId),
        sqlStr(qa.q),
        sqlStr(qa.a),
        sqlStr(qa.a),
        "true",
        sqlTs(randInt(1, 30)),
      ]);
    }
  }

  sqlChunks.push(...buildBatchInserts("ai_knowledge_chunks", ["id", "chunk_text", "metadata", "embedding", "created_at"], knowledgeRows, "ON CONFLICT DO NOTHING", 50));
  sqlChunks.push(...buildBatchInserts("ai_lab_embeddings", ["id", "lab_id", "description", "embedding", "updated_at"], labEmbedRows, "ON CONFLICT DO NOTHING", 50));
  sqlChunks.push(...buildBatchInserts("ai_listing_embeddings", ["id", "listing_id", "features", "embedding", "updated_at"], listingEmbedRows, "ON CONFLICT DO NOTHING", 100));
  sqlChunks.push(...buildBatchInserts("ai_user_lab_interactions", ["id", "user_id", "lab_id", "interaction_type", "interaction_score", "created_at"], interactionRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("ai_chat_sessions", ["id", "user_id", "status", "created_at", "updated_at"], chatSessionRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("ai_chat_messages", ["id", "session_id", "sender_role", "content", "tokens_used", "created_at"], chatMsgRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("ai_scan_qc_reports", ["id", "order_id", "scan_image_url", "qc_score", "detected_issues", "created_at"], qcRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("ai_usage_logs", ["id", "user_id", "action", "prompt_tokens", "completion_tokens", "total_tokens", "created_at"], aiUsageRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("ai_rbl_evaluation_runs", ["id", "model_version", "metrics", "run_date"], rblRunRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("ai_rbl_evaluation_samples", ["id", "run_id", "prompt", "expected_output", "actual_output", "is_passed", "created_at"], rblSampleRows, "ON CONFLICT DO NOTHING"));

  summaryCounts.ai_knowledge_chunks = knowledgeRows.length;
  summaryCounts.ai_lab_embeddings = labEmbedRows.length;
  summaryCounts.ai_listing_embeddings = listingEmbedRows.length;
  summaryCounts.ai_user_lab_interactions = interactionRows.length;
  summaryCounts.ai_chat_sessions = chatSessionRows.length;
  summaryCounts.ai_chat_messages = chatMsgRows.length;
  summaryCounts.ai_scan_qc_reports = qcRows.length;
  summaryCounts.ai_usage_logs = aiUsageRows.length;
  summaryCounts.ai_rbl_evaluation_runs = rblRunRows.length;
  summaryCounts.ai_rbl_evaluation_samples = rblSampleRows.length;

  // 14. Admin Disputes, Evidences, Moderation Tickets, Audit Logs
  const disputeStatuses = ["OPENED", "AWAITING_RESPONDENT_EVIDENCE", "UNDER_ADMIN_REVIEW", "RESOLVED_REFUND_BUYER", "RESOLVED_RELEASE_SELLER", "RESOLVED_SPLIT"];
  const disputeReasonsLab = ["DAMAGED_NEGATIVE", "SEVERE_SCAN_DEFECT", "SLA_EXTREME_DELAY"];
  const disputeReasonsMkt = ["ITEM_NOT_AS_DESCRIBED", "SHUTTER_METER_DEFECT", "COUNTERFEIT_OR_MISSING_ITEM"];

  const disputeRows = [];
  const evidenceRows = [];
  const ticketRows = [];
  const auditRows = [];
  const admins = users.filter((u) => u.roles.includes("ADMIN"));

  const priorityDemoDisputes = [
    allPaidOrders.find((o) => o.type === "LAB_ORDER" && o.id === labOrdersMeta[11].id),
    allPaidOrders.find((o) => o.type === "MARKETPLACE_ORDER" && o.id === mktOrdersMeta[2].id),
  ].filter(Boolean);
  const seenDisputeOrderIds = new Set(priorityDemoDisputes.map((o) => o.id));
  const disputedOrders = [
    ...priorityDemoDisputes,
    ...allPaidOrders.filter((o) => o.status === "DISPUTED" && !seenDisputeOrderIds.has(o.id)),
    ...allPaidOrders.filter((o) => o.status !== "DISPUTED" && !seenDisputeOrderIds.has(o.id)).slice(0, 45),
  ];
  for (let i = 0; i < Math.min(disputedOrders.length, 65); i++) {
    const ord = disputedOrders[i];
    const disputeId = makeUuid("70900000", i + 1);
    const isLab = ord.type === "LAB_ORDER";
    const status =
      i === 0
        ? "OPENED"
        : i === 1
        ? "UNDER_ADMIN_REVIEW"
        : disputeStatuses[i % disputeStatuses.length];
    const reasonMeta = {
      _meta: true,
      disputeType: isLab ? "LAB_ORDER_DISPUTE" : "MARKETPLACE_ORDER_DISPUTE",
      orderCode: ord.code,
      respondentUserId: ord.payeeId,
      reasonCategory: isLab ? disputeReasonsLab[i % 3] : disputeReasonsMkt[i % 3],
      claimDescription: isLab
        ? "Ảnh scan trả về có vệt xước và lọt sáng ở cạnh khung hình."
        : "Tốc độ màn trập chậm 1/2s có sai số nhẹ so với mô tả ban đầu.",
      requestedRefundAmountVnd: String(Math.round(ord.amount * 0.5)),
    };
    const isResolved = status.startsWith("RESOLVED_");
    const resNotes = isResolved
      ? JSON.stringify({
          _meta: true,
          refundToBuyerVnd: status === "RESOLVED_REFUND_BUYER" ? String(ord.amount) : status === "RESOLVED_SPLIT" ? String(Math.round(ord.amount * 0.5)) : "0",
          releaseToSellerVnd: status === "RESOLVED_RELEASE_SELLER" ? String(ord.amount) : status === "RESOLVED_SPLIT" ? String(Math.round(ord.amount * 0.5)) : "0",
          resolvedByAdminId: DEMO_IDS.adminUser,
          resolvedAt: new Date().toISOString(),
          resolutionNote: "Đã đối chiếu bằng chứng hình ảnh hai bên và xử lý hoàn/giải ngân theo quy định Escrow.",
        })
      : null;

    disputeRows.push([
      sqlStr(disputeId),
      sqlStr(ord.id),
      sqlStr(ord.payerId),
      sqlStr(JSON.stringify(reasonMeta)),
      sqlStr(status),
      sqlStr(resNotes),
      i === 0 ? sqlTs(0, 2) : i === 1 ? sqlTs(0, 1) : sqlTs(randInt(1, 25)),
      sqlTs(0),
    ]);

    for (let ev = 0; ev < 2; ev++) {
      const evAsset = evMedia[(i * 2 + ev) % evMedia.length];
      evidenceRows.push([
        sqlStr(makeUuid("70910000", evidenceRows.length + 1)),
        sqlStr(disputeId),
        sqlStr(ev === 0 ? ord.payerId : ord.payeeId),
        sqlStr(evAsset.objectKey),
        sqlStr(ev === 0 ? "Ảnh chụp hiện trạng do người khiếu nại cung cấp" : "Ảnh phản hồi đối chiếu từ bên bán/phòng lab"),
        sqlTs(randInt(1, 20)),
      ]);
    }
  }

  for (let i = 1; i <= 100; i++) {
    const eType = pick(["REVIEW", "LAB_PROFILE", "LISTING", "ROLE_APPLICATION", "LAB_APPROVAL"]);
    const eId = eType === "LISTING" ? listingsMeta[i % listingsMeta.length].id : labsMeta[i % labsMeta.length].uuid;
    ticketRows.push([
      sqlStr(makeUuid("70920000", i)),
      sqlStr(eType),
      sqlStr(eId),
      sqlStr(users[(i * 7) % users.length].id),
      sqlStr(pick(["POLICY_CHECK", "SPAM_CONTENT", "KYC_VERIFICATION", "QUALITY_AUDIT"])),
      sqlStr(i <= 35 ? "PENDING" : "RESOLVED"),
      sqlStr(admins[i % admins.length].id),
      sqlTs(randInt(1, 30)),
    ]);
  }

  for (let i = 1; i <= 200; i++) {
    auditRows.push([
      sqlStr(makeUuid("70930000", i)),
      sqlStr(admins[i % admins.length].id),
      sqlStr(pick(["APPROVE", "REJECT", "RESOLVE_DISPUTE", "APPROVE_PAYOUT"])),
      sqlStr(pick(["LAB_FILM_LAB", "IAM_ROLE_APPLICATION", "ADM_DISPUTE", "PAY_PAYOUT_REQUEST"])),
      sqlStr(labsMeta[i % labsMeta.length].uuid),
      sqlJson({ status: "PENDING" }),
      sqlJson({ status: "APPROVED", note: `Audit action #${i}` }),
      sqlStr(`10.0.${(i % 10) + 1}.${(i % 200) + 10}`),
      sqlTs(randInt(1, 45)),
    ]);
  }

  sqlChunks.push(...buildBatchInserts("adm_disputes", ["id", "order_id", "reporter_id", "reason", "status", "resolution_notes", "created_at", "updated_at"], disputeRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("adm_dispute_evidences", ["id", "dispute_id", "uploader_id", "file_url", "description", "created_at"], evidenceRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("adm_moderation_tickets", ["id", "entity_type", "entity_id", "reported_by", "issue_type", "status", "assigned_admin_id", "created_at"], ticketRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("adm_audit_logs", ["id", "admin_id", "action_type", "target_entity", "target_id", "old_values", "new_values", "ip_address", "created_at"], auditRows, "ON CONFLICT DO NOTHING"));

  summaryCounts.adm_disputes = disputeRows.length;
  summaryCounts.adm_dispute_evidences = evidenceRows.length;
  summaryCounts.adm_moderation_tickets = ticketRows.length;
  summaryCounts.adm_audit_logs = auditRows.length;

  // 15. Outbox Archive, Dead-Letter Queue & API Idempotency Keys
  const eventArchiveRows = [];
  const deadLetterRows = [];
  for (let i = 1; i <= 24; i++) {
    const pubId = makeUuid("70a00000", i);
    let listenerId;
    let eventType;
    let payloadObj;
    if (i <= 10) {
      const art = datasets.community.articles[i - 1];
      listenerId =
        "com.analoghub.platform.aiassistant.listener.RagKnowledgeSyncListener.onArticleApprovedForRag(com.analoghub.platform.community.event.ArticleApprovedForRagEvent)";
      eventType = "com.analoghub.platform.community.event.ArticleApprovedForRagEvent";
      payloadObj = {
        articleId: makeUuid("f1000001", i),
        slug: art.slug,
        title: art.title,
        category: art.category,
      };
    } else if (i <= 18) {
      const lo = labOrdersMeta[(i - 11) % labOrdersMeta.length];
      listenerId =
        "com.analoghub.platform.booking.listener.BookingPaymentAndDeliveryListener.onPaymentSucceeded(com.analoghub.platform.payment.event.PaymentSucceededEvent)";
      eventType = "com.analoghub.platform.payment.event.PaymentSucceededEvent";
      payloadObj = {
        orderId: lo.id,
        orderCode: lo.code,
        customerId: lo.customer.id,
        amountVnd: lo.totalAmount,
      };
    } else {
      const lo = labOrdersMeta[(i - 1) % labOrdersMeta.length];
      listenerId =
        "com.analoghub.platform.booking.listener.BookingPaymentAndDeliveryListener.onFilmBagDeliveredToLab(com.analoghub.platform.delivery.event.FilmBagDeliveredToLabEvent)";
      eventType = "com.analoghub.platform.delivery.event.FilmBagDeliveredToLabEvent";
      payloadObj = {
        orderId: lo.id,
        labId: lo.lab.uuid,
        deliveredAt: new Date(Date.now() - i * 3600 * 1000).toISOString(),
      };
    }
    const serialized = JSON.stringify(payloadObj);
    const hoursAgo = 4 + i * 2;
    eventArchiveRows.push([
      sqlStr(pubId),
      sqlStr(listenerId),
      sqlStr(eventType),
      sqlStr(serialized),
      `now() - interval '${hoursAgo} hours'`,
      `now() - interval '${hoursAgo} hours' + interval '2 seconds'`,
      "'COMPLETED'",
      1,
      "NULL",
    ]);

    if (i <= 6) {
      const isReplayed = i <= 4;
      deadLetterRows.push([
        sqlStr(makeUuid("70a10000", i)),
        sqlStr(pubId),
        sqlStr(eventType),
        sqlStr(listenerId),
        sqlStr(serialized),
        sqlStr(
          isReplayed
            ? "Exceeded max outbox retry attempts (5/5): Transient Ollama nomic-embed-text connection timeout"
            : "Exceeded max outbox retry attempts (5/5): Ollama embedding service returned HTTP 503"
        ),
        5,
        sqlStr(isReplayed ? "REPLAYED" : "DEAD"),
        `now() - interval '${hoursAgo} hours'`,
        isReplayed ? `now() - interval '${Math.max(1, hoursAgo - 2)} hours'` : "NULL",
      ]);
    }
  }

  const idemRows = [];
  for (let i = 1; i <= 10; i++) {
    const lo = labOrdersMeta[i - 1];
    const key = `idem-seed-bkg-${String(i).padStart(3, "0")}`;
    idemRows.push([
      sqlStr(key),
      sqlStr(lo.customer.id),
      "'/api/v1/bookings/lab-orders'",
      sqlStr(sha256Hex(`bkg:${lo.id}:${lo.code}`)),
      "'COMPLETED'",
      201,
      sqlJson({ success: true, data: { orderId: lo.id, orderCode: lo.code, totalAmountVnd: lo.totalAmount } }),
      sqlTs(randInt(1, 5)),
      `now() + interval '30 days'`,
    ]);
  }
  for (let i = 1; i <= 5; i++) {
    const mo = mktOrdersMeta[i - 1];
    const key = `idem-seed-mkt-${String(i).padStart(3, "0")}`;
    idemRows.push([
      sqlStr(key),
      sqlStr(mo.buyer.id),
      "'/api/v1/marketplace/orders'",
      sqlStr(sha256Hex(`mkt:${mo.id}:${mo.code}`)),
      "'COMPLETED'",
      201,
      sqlJson({ success: true, data: { orderId: mo.id, orderCode: mo.code, totalPayableVnd: mo.totalPayable } }),
      sqlTs(randInt(1, 5)),
      `now() + interval '30 days'`,
    ]);
  }
  for (let i = 1; i <= 3; i++) {
    const wsId = makeUuid("f4000001", i);
    const regUser = users[6 + i];
    const key = `idem-seed-ws-${String(i).padStart(3, "0")}`;
    idemRows.push([
      sqlStr(key),
      sqlStr(regUser.id),
      sqlStr(`/api/v1/community/workshops/${wsId}/register`),
      sqlStr(sha256Hex(`ws:${wsId}:${regUser.id}`)),
      "'COMPLETED'",
      201,
      sqlJson({ success: true, data: { workshopId: wsId, status: "CONFIRMED" } }),
      sqlTs(randInt(1, 3)),
      `now() + interval '30 days'`,
    ]);
  }

  sqlChunks.push(...buildBatchInserts("event_publication_archive", ["id", "listener_id", "event_type", "serialized_event", "publication_date", "completion_date", "status", "completion_attempts", "last_resubmission_date"], eventArchiveRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("outbox_dead_letters", ["id", "publication_id", "event_type", "listener_id", "serialized_event", "failure_reason", "retry_count", "status", "created_at", "replayed_at"], deadLetterRows, "ON CONFLICT DO NOTHING"));
  sqlChunks.push(...buildBatchInserts("sys_idempotency_keys", ["idempotency_key", "user_id", "request_path", "request_hash", "status", "response_status", "response_body", "created_at", "expires_at"], idemRows, "ON CONFLICT DO NOTHING"));

  summaryCounts.event_publication_archive = eventArchiveRows.length;
  summaryCounts.outbox_dead_letters = deadLetterRows.length;
  summaryCounts.sys_idempotency_keys = idemRows.length;

  sqlChunks.push("COMMIT;");

  // Build Elasticsearch bulk documents (exact mapping alignment)
  const nowIso = new Date().toISOString();
  const labEsPairs = labsMeta.map((l) => ({
    action: { index: { _index: "analoghub_labs_v1", _id: l.uuid } },
    doc: {
      labId: l.uuid,
      slug: l.slug,
      name: l.name,
      bio: l.bio,
      fullAddress: l.fullAddress,
      districtCode: l.districtCode,
      provinceCode: l.provinceCode,
      location: { lat: l.latitude, lon: l.longitude },
      coverImageUrl: `${baseUrl}/${l.coverObjectKey}`,
      status: l.status,
      supportedFormats: l.supportedFormats,
      supportedProcesses: l.supportedProcesses,
      scannerModels: l.scannerModels,
      minPriceVnd: l.minPriceVnd,
      maxPriceVnd: l.maxPriceVnd,
      estimatedTurnaroundHours: l.estimatedTurnaroundHours,
      isAcceptingOrders: l.status === "ACTIVE",
      avgRating: l.avgRating,
      reviewCount: l.reviewCount,
      updatedAt: nowIso,
    },
  }));

  const listingEsPairs = listingsMeta.map((m) => ({
    action: { index: { _index: "analoghub_listings_v1", _id: m.id } },
    doc: {
      listingId: m.id,
      sellerUserId: m.seller.id,
      slug: m.slug,
      title: m.title,
      description: m.description,
      category: m.category,
      brand: m.brand,
      modelName: m.modelName,
      conditionGrade: m.conditionGrade,
      priceVnd: m.priceVnd,
      allowPriceOffer: m.allowPriceOffer,
      allowSwap: m.allowSwap,
      preferredSwapItems: m.preferredSwapItems,
      thumbnailUrl: `${baseUrl}/${m.thumbnailKey}`,
      provinceCode: m.provinceCode,
      districtCode: m.districtCode,
      status: m.status,
      createdAt: new Date(Date.now() - m.hoursAgo * 3600 * 1000).toISOString(),
    },
  }));

  return {
    sqlText: sqlChunks.join("\n\n"),
    labEsPairs,
    listingEsPairs,
    summaryCounts,
    labsMeta,
    listingsMeta,
    articles: datasets.community.articles,
  };
}
