#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildSqlAndEsDocs, getDemoTenantUploads, loadSeedDatasets } from "./lib/sql_builder.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const ASSETS_DIR = path.join(__dirname, "assets");
const BUILD_DIR = path.join(__dirname, ".build");

const OFFER_STATUSES = new Set(["PENDING", "ACCEPTED", "REJECTED", "COUNTERED", "EXPIRED", "CANCELLED"]);
const DISPUTE_STATUSES = new Set(["OPENED", "AWAITING_RESPONDENT_EVIDENCE", "UNDER_ADMIN_REVIEW", "RESOLVED_REFUND_BUYER", "RESOLVED_RELEASE_SELLER", "RESOLVED_SPLIT"]);
const ARTICLE_CATEGORIES = new Set(["FILM_REVIEW", "DARKROOM_TECHNIQUE", "CAMERA_REPAIR", "BEGINNER_GUIDE"]);
const QC_STATUSES = new Set(["PENDING_AI", "GOOD", "UNDEREXPOSED", "OVEREXPOSED", "BLURRY", "LIGHT_LEAK", "DUST_SCRATCH"]);

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`VALIDATION FAILED: ${msg}`);
  }
}

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

function main() {
  const datasets = loadSeedDatasets(DATA_DIR);

  // 1. Dataset count checks
  assert(datasets.addresses.length >= 250, `Expected >=250 geo addresses, got ${datasets.addresses.length}`);
  assert(datasets.labs.length >= 80, `Expected >=80 real labs, got ${datasets.labs.length}`);
  assert(datasets.filmStocks.length >= 90, `Expected >=90 real film stocks, got ${datasets.filmStocks.length}`);
  assert(datasets.marketplaceModels.length >= 160, `Expected >=160 marketplace models, got ${datasets.marketplaceModels.length}`);
  assert(datasets.archive.scans.length >= 120, `Expected >=120 archive scans, got ${datasets.archive.scans.length}`);
  assert(datasets.archive.contactSheets.length >= 20, `Expected >=20 contact sheets, got ${datasets.archive.contactSheets.length}`);
  assert(datasets.opsMedia.avatars.length >= 80, `Expected >=80 avatars, got ${datasets.opsMedia.avatars.length}`);
  assert(datasets.community.articles.length >= 50, `Expected >=50 articles, got ${datasets.community.articles.length}`);
  assert(datasets.community.workshops.length >= 35, `Expected >=35 workshops, got ${datasets.community.workshops.length}`);

  // 2. Asset integrity, JPEG magic bytes, sha256, size <= 250KB, total <= 65MB
  const assets = datasets.manifest.assets || [];
  assert(assets.length >= 600, `Expected >=600 media manifest assets, got ${assets.length}`);
  let totalAssetBytes = 0;
  const manifestByKey = new Map();
  for (const a of assets) {
    assert(a.objectKey && a.localRelPath, `Manifest entry missing objectKey/localRelPath: ${JSON.stringify(a)}`);
    manifestByKey.set(a.objectKey, a);
    const abs = path.join(__dirname, a.localRelPath);
    assert(fs.existsSync(abs), `Missing asset file: ${a.localRelPath}`);
    const buf = fs.readFileSync(abs);
    assert(buf.length > 0 && buf.length <= 250 * 1024, `Asset ${a.localRelPath} size ${buf.length} exceeds 250KB`);
    assert(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff, `Asset ${a.localRelPath} is not a valid JPEG`);
    assert(buf.length === a.sizeBytes, `Size mismatch for ${a.localRelPath}: disk=${buf.length} vs manifest=${a.sizeBytes}`);
    assert(sha256Hex(buf) === a.sha256, `SHA256 mismatch for ${a.localRelPath}`);
    totalAssetBytes += buf.length;
  }

  const allDiskAssets = walkFiles(ASSETS_DIR);
  const diskTotalMb = allDiskAssets.reduce((acc, p) => acc + fs.statSync(p).size, 0) / (1024 * 1024);
  assert(diskTotalMb <= 65, `Total scripts/seed/assets size ${diskTotalMb.toFixed(2)} MB exceeds 65 MB limit`);

  // 3. Domain & Vietnam bounds checks
  for (const addr of datasets.addresses) {
    assert(addr.latitude >= 8.0 && addr.latitude <= 23.5, `Address lat out of VN bounds: ${addr.latitude}`);
    assert(addr.longitude >= 102.0 && addr.longitude <= 110.0, `Address lon out of VN bounds: ${addr.longitude}`);
    assert(addr.fullAddress.length <= 300, `Address too long: ${addr.fullAddress.length}`);
  }
  const labSlugs = new Set();
  const badLabNameRe = /(bánh|nha khoa|thang máy|rửa xe|xe máy|tôn|thép|cake|mart|spa|hair|nail|gym|karaoke|hotel|resort|làm vườn)/i;
  for (const lab of datasets.labs) {
    assert(!labSlugs.has(lab.slug), `Duplicate lab slug: ${lab.slug}`);
    labSlugs.add(lab.slug);
    assert(!badLabNameRe.test(lab.name), `False-positive non-photo lab name detected: ${lab.name}`);
    if (lab.name.includes("Noirfoto")) {
      assert(lab.districtCode === "769", `Noirfoto (Thủ Đức) must have districtCode '769', got ${lab.districtCode}`);
    }
    assert(lab.name.length <= 150, `Lab name > 150: ${lab.name}`);
    assert(lab.slug.length <= 160, `Lab slug > 160: ${lab.slug}`);
    assert(lab.fullAddress.length <= 300, `Lab address > 300: ${lab.fullAddress}`);
    assert(lab.latitude >= 8.0 && lab.latitude <= 23.5, `Lab lat out of VN bounds: ${lab.name}`);
    assert(lab.longitude >= 102.0 && lab.longitude <= 110.0, `Lab lon out of VN bounds: ${lab.name}`);
    assert(manifestByKey.has(lab.coverObjectKey), `Lab coverObjectKey missing in manifest: ${lab.coverObjectKey}`);
  }

  const stockCodes = new Set();
  for (const s of datasets.filmStocks) {
    assert(!stockCodes.has(s.code), `Duplicate film stock code: ${s.code}`);
    stockCodes.add(s.code);
    assert(s.code.length <= 64 && s.brand.length <= 80 && s.name.length <= 120, `Film stock field too long: ${s.code}`);
    assert((s.colorBalance || "").length <= 64 && (s.grainLevel || "").length <= 32, `Film stock desc too long: ${s.code}`);
  }

  for (const sc of datasets.archive.scans) {
    assert(QC_STATUSES.has(sc.qc.qcStatus), `Invalid QC status: ${sc.qc.qcStatus}`);
    assert(manifestByKey.has(sc.origKey) && manifestByKey.has(sc.webKey) && manifestByKey.has(sc.thumbKey), `Scan key missing in manifest: ${sc.id}`);
  }

  const articleSlugs = new Set();
  for (const art of datasets.community.articles) {
    assert(ARTICLE_CATEGORIES.has(art.category), `Invalid ArticleCategory: ${art.category}`);
    assert(!articleSlugs.has(art.slug), `Duplicate article slug: ${art.slug}`);
    articleSlugs.add(art.slug);
  }

  // 4. Verify generated SQL and ES NDJSON (if built, or build in-memory check)
  const publicBase = "http://localhost:9000/analoghub-media";
  const built = buildSqlAndEsDocs({ datasets, storagePublicBaseUrl: publicBase, fresh: true });
  const demoTenantKeys = new Set(getDemoTenantUploads(datasets).map((u) => u.objectKey));
  const allValidStorageKeys = new Set([...manifestByKey.keys(), ...demoTenantKeys]);
  for (const m of built.sqlText.matchAll(/'(private\/tenants\/[^']+\.jpg)'/g)) {
    assert(allValidStorageKeys.has(m[1]), `Unmapped private tenant S3 key in SQL: ${m[1]}`);
  }
  assert(built.sqlText.startsWith("BEGIN;"), "SQL must start with BEGIN;");
  assert(built.sqlText.trim().endsWith("COMMIT;"), "SQL must end with COMMIT;");
  assert(!/\bundefined\b/.test(built.sqlText), "Found literal 'undefined' in generated SQL");
  assert(!/\bNaN\b/.test(built.sqlText), "Found literal 'NaN' in generated SQL");
  assert(!built.sqlText.includes("[object Object]"), "Found '[object Object]' in generated SQL");
  assert(!/OFFER_PENDING|OFFER_ACCEPTED|OFFER_REJECTED|OFFER_COUNTERED|OFFER_EXPIRED/.test(built.sqlText), "Found legacy invalid OFFER_* status in SQL");

  // Verify 768 vector dimension on first sample vector literal
  const vecMatch = built.sqlText.match(/'\[([^\]]+)\]'::vector/);
  assert(vecMatch, "No ::vector literal found in SQL");
  assert(vecMatch[1].split(",").length === 768, `Expected 768 vector dims, got ${vecMatch[1].split(",").length}`);

  // Verify double-entry pay_wallet_ledger_entries balance per journal_group_id
  const journalNet = new Map();
  for (const m of built.sqlText.matchAll(/\('[0-9a-f-]+',\s*'([0-9a-f-]+)',\s*'[0-9a-f-]+',\s*'[0-9a-f-]+',\s*'(DEBIT|CREDIT)',\s*'[^']+',\s*([0-9]+\.[0-9]+),/g)) {
    const [, jgId, dir, amtStr] = m;
    const cents = Math.round(Number(amtStr) * 100);
    journalNet.set(jgId, (journalNet.get(jgId) || 0) + (dir === "CREDIT" ? cents : -cents));
  }
  assert(journalNet.size > 0, "No ledger journal groups found");
  for (const [jgId, net] of journalNet) {
    assert(net === 0, `Unbalanced ledger journal group ${jgId}: net=${net}`);
  }

  // Verify ES docs & NDJSON files if .build exists
  for (const p of built.labEsPairs) {
    assert(p.doc.coverImageUrl.startsWith(publicBase + "/"), `Invalid ES lab coverImageUrl: ${p.doc.coverImageUrl}`);
    const relKey = p.doc.coverImageUrl.slice(publicBase.length + 1);
    assert(manifestByKey.has(relKey), `ES lab coverImageUrl key missing in manifest: ${relKey}`);
  }
  for (const p of built.listingEsPairs) {
    assert(p.doc.thumbnailUrl.startsWith(publicBase + "/"), `Invalid ES listing thumbnailUrl: ${p.doc.thumbnailUrl}`);
    const relKey = p.doc.thumbnailUrl.slice(publicBase.length + 1);
    assert(manifestByKey.has(relKey), `ES listing thumbnailUrl key missing in manifest: ${relKey}`);
  }

  const sqlOut = path.join(BUILD_DIR, "seed_all.sql");
  if (fs.existsSync(sqlOut)) {
    for (const ndFile of ["es_labs.ndjson", "es_listings.ndjson"]) {
      const p = path.join(BUILD_DIR, ndFile);
      assert(fs.existsSync(p), `Missing ${ndFile}`);
      const lines = fs.readFileSync(p, "utf8").trim().split(/\r?\n/);
      assert(lines.length % 2 === 0, `${ndFile} must have even action/doc lines`);
      for (const l of lines) JSON.parse(l);
    }
  }

  // Enum sanity
  for (const s of OFFER_STATUSES) assert(s.length > 0);
  for (const s of DISPUTE_STATUSES) assert(s.length > 0);

  const totalRows = Object.values(built.summaryCounts).reduce((a, b) => a + b, 0);
  console.log("✅ ALL SEED VALIDATIONS PASSED!");
  console.log(`   - Real VN geo addresses : ${datasets.addresses.length}`);
  console.log(`   - Real VN film labs/hubs: ${datasets.labs.length}`);
  console.log(`   - Real film stocks      : ${datasets.filmStocks.length}`);
  console.log(`   - Real marketplace models: ${datasets.marketplaceModels.length}`);
  console.log(`   - Real film scan triplets: ${datasets.archive.scans.length} (+ ${datasets.archive.contactSheets.length} contact sheets)`);
  console.log(`   - Manifest assets       : ${assets.length} (${diskTotalMb.toFixed(2)} MB on disk)`);
  console.log(`   - SQL tables seeded     : ${Object.keys(built.summaryCounts).length} (${totalRows} rows)`);
  console.log(`   - ES docs ready         : ${built.labEsPairs.length} labs, ${built.listingEsPairs.length} listings`);
}

main();
