#!/usr/bin/env node
import crypto from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateBulkSqlAndSearchDocs } from "./seed_bulk_generator.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..", "..");
const ENV_PATH = path.join(ROOT_DIR, ".env");
const ASSETS_DIR = path.join(__dirname, ".generated-assets");
const SQL_PATH = path.join(__dirname, "seed_data.sql");
const BULK_SQL_PATH = path.join(ASSETS_DIR, "seed_bulk.sql");

// Generated via Spring BCryptPasswordEncoder(10) for plain password: Analog@123
const BCRYPT_ANALOG_123 =
  "$2a$10$O0OEGo79kq4ERptBC1StfuyzD7rDGLiqDl7CMWGuNfKrBGDBBzG.S";

function loadEnvFile(envFile) {
  const env = {};
  if (!fs.existsSync(envFile)) {
    return env;
  }
  const lines = fs.readFileSync(envFile, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

const env = loadEnvFile(ENV_PATH);
const PG_USER = env.POSTGRES_USER || "analoghub";
const PG_DB = env.POSTGRES_DB || "analoghub";
const PG_CONTAINER = env.POSTGRES_CONTAINER_NAME || "analoghub-postgres";
const ES_BASE_URL = (env.ES_URIS || "http://127.0.0.1:9200").replace(
  "localhost",
  "127.0.0.1"
);
const STORAGE_ENDPOINT = (env.STORAGE_ENDPOINT || "http://127.0.0.1:9000").replace(
  "localhost",
  "127.0.0.1"
);
const STORAGE_PUBLIC_BASE_URL =
  env.STORAGE_PUBLIC_BASE_URL || "http://localhost:9000/analoghub-media";
const STORAGE_BUCKET = env.STORAGE_BUCKET_NAME || "analoghub-media";
const STORAGE_REGION = env.STORAGE_REGION || "us-east-1";
const S3_ACCESS_KEY = env.STORAGE_ACCESS_KEY || "minioadmin";
const S3_SECRET_KEY = env.STORAGE_SECRET_KEY || "minioadmin";

function findJavaExe() {
  const candidates = [
    process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, "bin", "java.exe") : "",
    "C:\\Users\\Gia Huy\\.jdks\\ms-21.0.12.1\\bin\\java.exe",
    "java",
  ].filter(Boolean);
  for (const c of candidates) {
    if (c === "java" || fs.existsSync(c)) return c;
  }
  return "java";
}

// ---------- AWS Signature V4 Helper for MinIO ----------
function hmacSha256(key, data, encoding) {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest(encoding);
}

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function encodeS3Path(p) {
  return p
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

async function s3Request({ method, objectPath, query = "", body = Buffer.alloc(0), contentType }) {
  const urlObj = new URL(STORAGE_ENDPOINT);
  const host = urlObj.host;
  const canonicalUri = encodeS3Path(objectPath);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const payloadBuf = Buffer.isBuffer(body) ? body : Buffer.from(body, "utf8");
  const payloadHash = sha256Hex(payloadBuf);

  const headersToSign = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    headersToSign["content-type"] = contentType;
  }

  const sortedHeaderKeys = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${headersToSign[k].trim()}\n`)
    .join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    query,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${STORAGE_REGION}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(Buffer.from(canonicalRequest, "utf8")),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${S3_SECRET_KEY}`, dateStamp);
  const kRegion = hmacSha256(kDate, STORAGE_REGION);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = hmacSha256(kSigning, stringToSign, "hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${S3_ACCESS_KEY}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const fullUrl = `${STORAGE_ENDPOINT}${canonicalUri}${query ? `?${query}` : ""}`;
  const res = await fetch(fullUrl, {
    method,
    headers: {
      ...headersToSign,
      Authorization: authorization,
    },
    body: method === "GET" || method === "HEAD" ? undefined : payloadBuf,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`S3 ${method} ${fullUrl} failed (${res.status}): ${text}`);
  }
  return res;
}

async function ensureMinioBucketAndPolicy() {
  try {
    await s3Request({ method: "HEAD", objectPath: `/${STORAGE_BUCKET}` });
  } catch {
    await s3Request({ method: "PUT", objectPath: `/${STORAGE_BUCKET}` });
  }

  const publicReadPolicy = JSON.stringify({
    Version: "2012-10-17",
    Statement: [
      {
        Sid: "AllowPublicReadForPublicPrefix",
        Effect: "Allow",
        Principal: { AWS: ["*"] },
        Action: ["s3:GetObject"],
        Resource: [`arn:aws:s3:::${STORAGE_BUCKET}/public/*`],
      },
    ],
  });

  await s3Request({
    method: "PUT",
    objectPath: `/${STORAGE_BUCKET}`,
    query: "policy=",
    body: publicReadPolicy,
    contentType: "application/json",
  });
}

async function uploadFileToMinio(localFile, objectKey) {
  const buf = fs.readFileSync(localFile);
  await s3Request({
    method: "PUT",
    objectPath: `/${STORAGE_BUCKET}/${objectKey}`,
    body: buf,
    contentType: "image/jpeg",
  });
  return {
    key: objectKey,
    sizeBytes: buf.length,
    sha256: sha256Hex(buf),
    publicUrl: `${STORAGE_PUBLIC_BASE_URL}/${objectKey}`,
  };
}

async function runWithConcurrency(items, concurrency, workerFn) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= items.length) break;
        results[idx] = await workerFn(items[idx], idx);
      }
    })
  );
  return results;
}

function queryPostgresMap(sql) {
  const res = spawnSync(
    "docker",
    ["exec", "-i", PG_CONTAINER, "psql", "-U", PG_USER, "-d", PG_DB, "-Atc", sql],
    { encoding: "utf8" }
  );
  if (res.status !== 0) {
    throw new Error(`Postgres query failed: ${res.stderr || res.stdout}`);
  }
  const map = {};
  for (const line of res.stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [k, v] = trimmed.split("|");
    if (k && v) map[k] = v;
  }
  return map;
}

async function postEsBulkInChunks(docPairs, chunkSize = 200) {
  for (let i = 0; i < docPairs.length; i += chunkSize) {
    const slice = docPairs.slice(i, i + chunkSize);
    const lines = [];
    for (const pair of slice) {
      lines.push(JSON.stringify(pair.action));
      lines.push(JSON.stringify(pair.doc));
    }
    const res = await fetch(`${ES_BASE_URL}/_bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/x-ndjson" },
      body: lines.join("\n") + "\n",
    });
    const json = await res.json();
    if (!res.ok || json.errors) {
      throw new Error(`ES bulk chunk [${i}..${i + slice.length}] failed: ${JSON.stringify(json).slice(0, 1200)}`);
    }
  }
}

// ---------- Deterministic Seed UUIDs ----------
const IDS = {
  // Users
  customerUser: "a0000001-0000-4000-8000-000000000001", // khachhang@analoghub.vn
  sellerUser: "a0000001-0000-4000-8000-000000000002",   // nguoiban@analoghub.vn
  labOwnerUser: "a0000001-0000-4000-8000-000000000003", // labowner@analoghub.vn
  expertUser: "a0000001-0000-4000-8000-000000000004",   // chuyengia@analoghub.vn
  adminUser: "a0000001-0000-4000-8000-000000000005",    // admin@analoghub.vn

  // Addresses
  addrCustomerHcm: "a0000002-0000-4000-8000-000000000001",
  addrCustomerHn: "a0000002-0000-4000-8000-000000000002",
  addrSellerHcm: "a0000002-0000-4000-8000-000000000003",

  // Labs
  lab1: "b0000001-0000-4000-8000-000000000001", // Nang Film Lab - Quan 1
  lab2: "b0000001-0000-4000-8000-000000000002", // Buong Toi Sai Gon - Quan 3
  lab3: "b0000001-0000-4000-8000-000000000003", // Zone 5 Analog - Ba Dinh
  lab4: "b0000001-0000-4000-8000-000000000004", // Ho Guom Film House
  lab5: "b0000001-0000-4000-8000-000000000005", // Song Han Film Lab

  // Lab Packages (Lab 1..5)
  pkg1_1: "b1000001-0000-4000-8000-000000000001",
  pkg1_2: "b1000001-0000-4000-8000-000000000002",
  pkg1_3: "b1000001-0000-4000-8000-000000000003",
  pkg1_4: "b1000001-0000-4000-8000-000000000004",
  pkg2_1: "b1000002-0000-4000-8000-000000000001",
  pkg2_2: "b1000002-0000-4000-8000-000000000002",
  pkg2_3: "b1000002-0000-4000-8000-000000000003",
  pkg3_1: "b1000003-0000-4000-8000-000000000001",
  pkg3_2: "b1000003-0000-4000-8000-000000000002",
  pkg3_3: "b1000003-0000-4000-8000-000000000003",
  pkg4_1: "b1000004-0000-4000-8000-000000000001",
  pkg4_2: "b1000004-0000-4000-8000-000000000002",
  pkg5_1: "b1000005-0000-4000-8000-000000000001",
  pkg5_2: "b1000005-0000-4000-8000-000000000002",

  // Film stocks (extra 4; first 8 come from V5)
  stockPortra160_120: "b2000001-0000-4000-8000-000000000001",
  stockDelta3200: "b2000001-0000-4000-8000-000000000002",
  stockProvia100f: "b2000001-0000-4000-8000-000000000003",
  stockEktar100: "b2000001-0000-4000-8000-000000000004",

  // Bookings & Film Rolls
  labOrderCompleted: "c0000001-0000-4000-8000-000000000001",
  labOrderProcessing: "c0000001-0000-4000-8000-000000000002",
  labOrderWaitingFilm: "c0000001-0000-4000-8000-000000000003",
  labOrderItem1: "c1000001-0000-4000-8000-000000000001",
  labOrderItem2: "c1000001-0000-4000-8000-000000000002",
  labOrderItem3: "c1000001-0000-4000-8000-000000000003",
  labOrderItem4: "c1000001-0000-4000-8000-000000000004",
  wflRoll1: "c2000001-0000-4000-8000-000000000001",
  wflRoll2: "c2000001-0000-4000-8000-000000000002",
  wflRoll3: "c2000001-0000-4000-8000-000000000003",
  wflRoll4: "c2000001-0000-4000-8000-000000000004",

  // Digital Archive
  albumDalat: "d0000001-0000-4000-8000-000000000001",
  albumSaigon: "d0000001-0000-4000-8000-000000000002",
  arcRoll1: "d1000001-0000-4000-8000-000000000001",
  arcRoll2: "d1000001-0000-4000-8000-000000000002",

  // Marketplace Listings (8)
  mktNikonFm2n: "e0000001-0000-4000-8000-000000000001",
  mktLeicaM6: "e0000001-0000-4000-8000-000000000002",
  mktContaxT2: "e0000001-0000-4000-8000-000000000003",
  mktRolleiflex: "e0000001-0000-4000-8000-000000000004",
  mktZeiss50: "e0000001-0000-4000-8000-000000000005",
  mktPortraPack: "e0000001-0000-4000-8000-000000000006",
  mktContaxFlash: "e0000001-0000-4000-8000-000000000007",
  mktPatersonTank: "e0000001-0000-4000-8000-000000000008",
  mktPentaxK1000Customer: "e0000001-0000-4000-8000-000000000009", // owned by khachhang@analoghub.vn

  // Marketplace Offers & Orders
  offerToCustomerListing: "e1000001-0000-4000-8000-000000000001",
  offerFromCustomerOnNikon: "e1000001-0000-4000-8000-000000000002",
  mktOrderInspecting: "e2000001-0000-4000-8000-000000000001",
  mktOrderCompleted: "e2000001-0000-4000-8000-000000000002",

  // Messaging
  convMarket: "f0000001-0000-4000-8000-000000000001",
  convLab: "f0000001-0000-4000-8000-000000000002",

  // Community
  art1: "f1000001-0000-4000-8000-000000000001",
  art2: "f1000001-0000-4000-8000-000000000002",
  art3: "f1000001-0000-4000-8000-000000000003",
  art4: "f1000001-0000-4000-8000-000000000004",
  disc1: "f2000001-0000-4000-8000-000000000001",
  disc2: "f2000001-0000-4000-8000-000000000002",
  disc3: "f2000001-0000-4000-8000-000000000003",
  disc4: "f2000001-0000-4000-8000-000000000004",
  cmt1: "f3000001-0000-4000-8000-000000000001",
  cmt2: "f3000001-0000-4000-8000-000000000002",
  cmt3: "f3000001-0000-4000-8000-000000000003",
  ws1: "f4000001-0000-4000-8000-000000000001",
  ws2: "f4000001-0000-4000-8000-000000000002",
  ws3: "f4000001-0000-4000-8000-000000000003",

  // Wallets & Payments
  walletCustomer: "a5000001-0000-4000-8000-000000000001",
  walletSeller: "a5000001-0000-4000-8000-000000000002",
  walletLabOwner: "a5000001-0000-4000-8000-000000000003",
  walletExpert: "a5000001-0000-4000-8000-000000000004",
  walletAdmin: "a5000001-0000-4000-8000-000000000005",
  txnMktInspect: "a6000001-0000-4000-8000-000000000001",
  txnMktComplete: "a6000001-0000-4000-8000-000000000002",
  txnLabComplete: "a6000001-0000-4000-8000-000000000003",
  escrowMktInspect: "a7000001-0000-4000-8000-000000000001",
  escrowMktComplete: "a7000001-0000-4000-8000-000000000002",
};

function sqlStr(val) {
  if (val === null || val === undefined) return "NULL";
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlJson(obj) {
  return `${sqlStr(JSON.stringify(obj))}::jsonb`;
}

function frameUuid(rollIdx, frameNum) {
  const r = String(rollIdx).padStart(4, "0");
  const f = String(frameNum).padStart(12, "0");
  return `d200${r}-0000-4000-8000-${f}`;
}

async function main() {
  console.log("1/4 Generating valid film & camera JPEG assets...");
  const javaExe = findJavaExe();
  execFileSync(javaExe, [path.join(__dirname, "GenerateSeedJpegs.java"), ASSETS_DIR], {
    stdio: "inherit",
  });

  console.log("2/4 Uploading seed assets to MinIO (" + STORAGE_ENDPOINT + ")...");
  await ensureMinioBucketAndPolicy();

  const labImageKeys = {
    lab1: `public/labs/${IDS.lab1}/cover.jpg`,
    lab2: `public/labs/${IDS.lab2}/cover.jpg`,
    lab3: `public/labs/${IDS.lab3}/cover.jpg`,
    lab4: `public/labs/${IDS.lab4}/cover.jpg`,
    lab5: `public/labs/${IDS.lab5}/cover.jpg`,
  };
  const labImageUrls = {};
  const labFiles = ["lab-1.jpg", "lab-2.jpg", "lab-3.jpg", "lab-4.jpg", "lab-5.jpg"];
  for (let i = 0; i < 5; i++) {
    const k = `lab${i + 1}`;
    const res = await uploadFileToMinio(path.join(ASSETS_DIR, labFiles[i]), labImageKeys[k]);
    labImageUrls[k] = res.publicUrl;
  }

  const avatarKeys = {
    customer: `public/avatars/${IDS.customerUser}/avatar.jpg`,
    seller: `public/avatars/${IDS.sellerUser}/avatar.jpg`,
    labOwner: `public/avatars/${IDS.labOwnerUser}/avatar.jpg`,
    expert: `public/avatars/${IDS.expertUser}/avatar.jpg`,
    admin: `public/avatars/${IDS.adminUser}/avatar.jpg`,
  };
  await uploadFileToMinio(path.join(ASSETS_DIR, "avatar-customer.jpg"), avatarKeys.customer);
  await uploadFileToMinio(path.join(ASSETS_DIR, "avatar-seller.jpg"), avatarKeys.seller);
  await uploadFileToMinio(path.join(ASSETS_DIR, "avatar-labowner.jpg"), avatarKeys.labOwner);
  await uploadFileToMinio(path.join(ASSETS_DIR, "avatar-expert.jpg"), avatarKeys.expert);
  await uploadFileToMinio(path.join(ASSETS_DIR, "avatar-admin.jpg"), avatarKeys.admin);

  const mktAssets = [
    { id: IDS.mktNikonFm2n, files: ["mkt-nikon-fm2n.jpg", "mkt-nikon-fm2n-2.jpg"] },
    { id: IDS.mktLeicaM6, files: ["mkt-leica-m6.jpg", "mkt-leica-m6-2.jpg"] },
    { id: IDS.mktContaxT2, files: ["mkt-contax-t2.jpg"] },
    { id: IDS.mktRolleiflex, files: ["mkt-rolleiflex.jpg"] },
    { id: IDS.mktZeiss50, files: ["mkt-zeiss-50.jpg"] },
    { id: IDS.mktPortraPack, files: ["mkt-portra-pack.jpg"] },
    { id: IDS.mktContaxFlash, files: ["mkt-contax-flash.jpg"] },
    { id: IDS.mktPatersonTank, files: ["mkt-paterson-tank.jpg"] },
    { id: IDS.mktPentaxK1000Customer, files: ["mkt-nikon-fm2n-2.jpg"] },
  ];
  const mktUploadedById = {};
  for (const item of mktAssets) {
    mktUploadedById[item.id] = [];
    for (let idx = 0; idx < item.files.length; idx++) {
      const key = `public/marketplace/${item.id}/photo-${idx + 1}.jpg`;
      const up = await uploadFileToMinio(path.join(ASSETS_DIR, item.files[idx]), key);
      mktUploadedById[item.id].push({ key, url: up.publicUrl });
    }
  }

  // Upload Archive Roll 1 (6 frames) & Roll 2 (4 frames)
  const roll1ContactKey = `private/tenants/${IDS.lab1}/orders/${IDS.labOrderCompleted}/rolls/${IDS.wflRoll1}/contact_sheet.jpg`;
  const roll2ContactKey = `private/tenants/${IDS.lab1}/orders/${IDS.labOrderCompleted}/rolls/${IDS.wflRoll2}/contact_sheet.jpg`;
  await uploadFileToMinio(path.join(ASSETS_DIR, "roll1_contact.jpg"), roll1ContactKey);
  await uploadFileToMinio(path.join(ASSETS_DIR, "roll2_contact.jpg"), roll2ContactKey);

  const roll1FramesMeta = [];
  for (let n = 1; n <= 6; n++) {
    const pad = String(n).padStart(2, "0");
    const base = `roll1_f${pad}`;
    const kOrig = `private/tenants/${IDS.lab1}/orders/${IDS.labOrderCompleted}/rolls/${IDS.wflRoll1}/frames/${pad}_original.jpg`;
    const kWeb = `private/tenants/${IDS.lab1}/orders/${IDS.labOrderCompleted}/rolls/${IDS.wflRoll1}/frames/${pad}_preview.jpg`;
    const kThumb = `private/tenants/${IDS.lab1}/orders/${IDS.labOrderCompleted}/rolls/${IDS.wflRoll1}/frames/${pad}_thumb.jpg`;
    const origMeta = await uploadFileToMinio(path.join(ASSETS_DIR, `${base}_orig.jpg`), kOrig);
    await uploadFileToMinio(path.join(ASSETS_DIR, `${base}_web.jpg`), kWeb);
    await uploadFileToMinio(path.join(ASSETS_DIR, `${base}_thumb.jpg`), kThumb);
    roll1FramesMeta.push({ n, kOrig, kWeb, kThumb, sizeBytes: origMeta.sizeBytes, sha256: origMeta.sha256 });
  }

  const roll2FramesMeta = [];
  for (let n = 1; n <= 4; n++) {
    const pad = String(n).padStart(2, "0");
    const base = `roll2_f${pad}`;
    const kOrig = `private/tenants/${IDS.lab1}/orders/${IDS.labOrderCompleted}/rolls/${IDS.wflRoll2}/frames/${pad}_original.jpg`;
    const kWeb = `private/tenants/${IDS.lab1}/orders/${IDS.labOrderCompleted}/rolls/${IDS.wflRoll2}/frames/${pad}_preview.jpg`;
    const kThumb = `private/tenants/${IDS.lab1}/orders/${IDS.labOrderCompleted}/rolls/${IDS.wflRoll2}/frames/${pad}_thumb.jpg`;
    const origMeta = await uploadFileToMinio(path.join(ASSETS_DIR, `${base}_orig.jpg`), kOrig);
    await uploadFileToMinio(path.join(ASSETS_DIR, `${base}_web.jpg`), kWeb);
    await uploadFileToMinio(path.join(ASSETS_DIR, `${base}_thumb.jpg`), kThumb);
    roll2FramesMeta.push({ n, kOrig, kWeb, kThumb, sizeBytes: origMeta.sizeBytes, sha256: origMeta.sha256 });
  }

  // Upload 218 Seed Image Pool files to MinIO concurrently
  const POOL_DIR = path.join(ASSETS_DIR, "pool");
  const poolTasks = [];
  for (let i = 1; i <= 32; i++) {
    const p = String(i).padStart(2, "0");
    poolTasks.push({ group: "avatars", idx: i - 1, file: `avatar-${p}.jpg`, key: `public/avatars/seed/avatar-${p}.jpg` });
  }
  for (let i = 1; i <= 20; i++) {
    const p = String(i).padStart(2, "0");
    poolTasks.push({ group: "labs", idx: i - 1, file: `lab-${p}.jpg`, key: `public/labs/seed/lab-${p}.jpg` });
  }
  for (let i = 1; i <= 30; i++) {
    const p = String(i).padStart(2, "0");
    poolTasks.push({ group: "mkt", idx: i - 1, file: `mkt-${p}.jpg`, key: `public/marketplace/seed/mkt-${p}.jpg` });
  }
  for (let i = 1; i <= 30; i++) {
    const p = String(i).padStart(2, "0");
    poolTasks.push({ group: "frameOrig", idx: i - 1, file: `frame-${p}_orig.jpg`, key: `private/tenants/seed-pool/frames/frame-${p}_original.jpg` });
    poolTasks.push({ group: "frameWeb", idx: i - 1, file: `frame-${p}_web.jpg`, key: `private/tenants/seed-pool/frames/frame-${p}_preview.jpg` });
    poolTasks.push({ group: "frameThumb", idx: i - 1, file: `frame-${p}_thumb.jpg`, key: `private/tenants/seed-pool/frames/frame-${p}_thumb.jpg` });
  }
  for (let i = 1; i <= 12; i++) {
    const p = String(i).padStart(2, "0");
    poolTasks.push({ group: "contactSheets", idx: i - 1, file: `contact-${p}.jpg`, key: `private/tenants/seed-pool/contact-sheets/contact-${p}.jpg` });
  }
  for (let i = 1; i <= 10; i++) {
    const p = String(i).padStart(2, "0");
    poolTasks.push({ group: "pods", idx: i - 1, file: `pod-${p}.jpg`, key: `public/community/seed/pod-${p}.jpg` });
  }
  for (let i = 1; i <= 12; i++) {
    const p = String(i).padStart(2, "0");
    poolTasks.push({ group: "evidences", idx: i - 1, file: `evidence-${p}.jpg`, key: `public/community/seed/evidence-${p}.jpg` });
  }
  for (let i = 1; i <= 12; i++) {
    const p = String(i).padStart(2, "0");
    poolTasks.push({ group: "community", idx: i - 1, file: `community-${p}.jpg`, key: `public/community/seed/community-${p}.jpg` });
  }

  console.log(`Uploading ${poolTasks.length} seed pool images to MinIO (concurrency=16)...`);
  const uploadedPoolResults = await runWithConcurrency(poolTasks, 16, async (task) => {
    const meta = await uploadFileToMinio(path.join(POOL_DIR, task.file), task.key);
    return { ...task, ...meta };
  });

  const poolAssets = {
    avatars: new Array(32),
    labs: new Array(20),
    mkt: new Array(30),
    frames: Array.from({ length: 30 }, () => ({})),
    contactSheets: new Array(12),
    pods: new Array(10),
    evidences: new Array(12),
    community: new Array(12),
  };
  for (const r of uploadedPoolResults) {
    if (r.group === "frameOrig") {
      poolAssets.frames[r.idx].origKey = r.key;
      poolAssets.frames[r.idx].sizeBytes = r.sizeBytes;
      poolAssets.frames[r.idx].sha256 = r.sha256;
    } else if (r.group === "frameWeb") {
      poolAssets.frames[r.idx].webKey = r.key;
    } else if (r.group === "frameThumb") {
      poolAssets.frames[r.idx].thumbKey = r.key;
    } else {
      poolAssets[r.group][r.idx] = { key: r.key, publicUrl: r.publicUrl, sizeBytes: r.sizeBytes, sha256: r.sha256 };
    }
  }

  console.log("3/4 Generating idempotent PostgreSQL seed script (demo + bulk) and executing against " + PG_CONTAINER + "...");

  const roll1TotalBytes = roll1FramesMeta.reduce((acc, f) => acc + f.sizeBytes, 0);
  const roll2TotalBytes = roll2FramesMeta.reduce((acc, f) => acc + f.sizeBytes, 0);

  const labsData = [
    {
      id: IDS.lab1,
      slug: "nang-film-lab-quan-1",
      name: "Nắng Film Lab — Quận 1",
      bio: "Phòng lab tráng scan C-41, ECN-2 và Đen trắng thủ công giữa trung tâm Quận 1. Sử dụng máy quét Noritsu HS-1800 & Frontier SP-3000 cho tông da dịu mắt, giữ trọn hạt phim tự nhiên và cam kết hoàn 100% phí scan nếu cuộn phim trắng.",
      phone: "0903888101",
      fullAddress: "42/8 Trần Cao Vân, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh",
      districtCode: "760",
      provinceCode: "79",
      lat: 10.7834,
      lon: 106.6975,
      rating: 4.92,
      reviews: 128,
      coverKey: labImageKeys.lab1,
      coverUrl: labImageUrls.lab1,
      formats: ["FMT_135", "FMT_120"],
      processes: ["C41", "ECN2", "BW"],
      scanners: ["NORITSU_HS1800", "FRONTIER_SP3000"],
      minPrice: 60000,
      maxPrice: 150000,
      turnaround: 18,
    },
    {
      id: IDS.lab2,
      slug: "buong-toi-saigon-quan-3",
      name: "Buồng Tối Sài Gòn — Quận 3",
      bio: "Không gian darkroom chuyên sâu cho phim điện ảnh ECN-2 (tẩy lớp than remjet sạch tuyệt đối), tráng đen trắng thủ công bằng thuốc Kodak D-76 / Rodinal và hỗ trợ Push/Pull theo yêu cầu từng cuộn.",
      phone: "0903888102",
      fullAddress: "184/12 Lê Văn Sỹ, Phường 10, Quận 3, TP. Hồ Chí Minh",
      districtCode: "770",
      provinceCode: "79",
      lat: 10.7891,
      lon: 106.6782,
      rating: 4.86,
      reviews: 94,
      coverKey: labImageKeys.lab2,
      coverUrl: labImageUrls.lab2,
      formats: ["FMT_135", "FMT_120"],
      processes: ["C41", "ECN2", "BW"],
      scanners: ["NORITSU_HS1800", "DSLR"],
      minPrice: 65000,
      maxPrice: 170000,
      turnaround: 24,
    },
    {
      id: IDS.lab3,
      slug: "zone5-analog-ba-dinh",
      name: "Zone 5 Analog Lab — Ba Đình",
      bio: "Phòng lab lâu năm tại Hà Nội chuyên ảnh chân dung Portra trên Noritsu HS-1800 và quét file TIFF 16-bit độ phân giải cao cho triển lãm và in ấn mỹ thuật.",
      phone: "0903888103",
      fullAddress: "27 Phan Đình Phùng, Phường Quán Thánh, Quận Ba Đình, Hà Nội",
      districtCode: "001",
      provinceCode: "01",
      lat: 21.0405,
      lon: 105.8406,
      rating: 4.95,
      reviews: 156,
      coverKey: labImageKeys.lab3,
      coverUrl: labImageUrls.lab3,
      formats: ["FMT_135", "FMT_120"],
      processes: ["C41", "BW", "E6"],
      scanners: ["NORITSU_HS1800", "DSLR"],
      minPrice: 65000,
      maxPrice: 185000,
      turnaround: 20,
    },
    {
      id: IDS.lab4,
      slug: "ho-guom-film-house",
      name: "Hồ Gươm Film House — Hoàn Kiếm",
      bio: "Tiệm tráng scan thân thiện ngay trung tâm Phố Cổ, nổi bật với máy quét Fujifilm Frontier SP-3000 cho sắc xanh hoài cổ và dịch vụ trả phim gốc tận nhà trong ngày.",
      phone: "0903888104",
      fullAddress: "18 Hàng Bông, Phường Hàng Gai, Quận Hoàn Kiếm, Hà Nội",
      districtCode: "002",
      provinceCode: "01",
      lat: 21.0315,
      lon: 105.8492,
      rating: 4.81,
      reviews: 73,
      coverKey: labImageKeys.lab4,
      coverUrl: labImageUrls.lab4,
      formats: ["FMT_135"],
      processes: ["C41", "ECN2"],
      scanners: ["FRONTIER_SP3000"],
      minPrice: 55000,
      maxPrice: 120000,
      turnaround: 16,
    },
    {
      id: IDS.lab5,
      slug: "song-han-film-lab",
      name: "Sông Hàn Film Lab — Hải Châu",
      bio: "Điểm hẹn gửi phim hàng đầu miền Trung bên bờ sông Hàn. Nhận tráng phim màu C-41, đen trắng và trả ảnh qua Kho ảnh số AnalogHub trong vòng 24 giờ.",
      phone: "0903888105",
      fullAddress: "64 Phan Châu Trinh, Phường Hải Châu I, Quận Hải Châu, Đà Nẵng",
      districtCode: "492",
      provinceCode: "48",
      lat: 16.0681,
      lon: 108.2211,
      rating: 4.78,
      reviews: 52,
      coverKey: labImageKeys.lab5,
      coverUrl: labImageUrls.lab5,
      formats: ["FMT_135", "FMT_120"],
      processes: ["C41", "BW"],
      scanners: ["FRONTIER_SP3000"],
      minPrice: 60000,
      maxPrice: 140000,
      turnaround: 24,
    },
  ];

  const listingsData = [
    {
      id: IDS.mktNikonFm2n,
      sellerId: IDS.sellerUser,
      slug: "nikon-fm2n-chrome-nikkor-50mm-f14-ais",
      title: "Nikon FM2n Chrome kèm ống kính Nikkor 50mm f/1.4 AI-S",
      description:
        "Thân máy cơ huyền thoại Nikon FM2n bản màn trập tổ ong titan tốc độ tối đa 1/4000s, hoạt động hoàn toàn không phụ thuộc pin. Đo sáng LED +- chuẩn xác, mút chắn sáng mới thay tại tiệm uy tín. Đi kèm ống kính Nikkor 50mm f/1.4 AI-S kính trong veo, không mốc rễ, tặng kèm dây đeo da và cap trước zin.",
      category: "CAMERA_BODY",
      brand: "Nikon",
      modelName: "FM2n + Nikkor 50mm f/1.4 AI-S",
      conditionGrade: "NEAR_MINT",
      specs: {
        shutterSpeedAccuracy: "Chuẩn từ 1s – 1/4000s (màn trập Titan)",
        lightMeterStatus: "Hoạt động nhạy, đèn LED +/- rõ nét",
        opticsCondition: "Kính trước sau trong sạch, không mốc rễ",
        lightSealCondition: "Đã thay mút chắn sáng mới, bao không lộ sáng",
        mountType: "Ngàm Nikon F (AI-S)",
      },
      priceVnd: 8900000,
      allowPriceOffer: true,
      allowSwap: true,
      preferredSwapItems: "Ưu tiên giao lưu Contax G1 hoặc Leica CL bù trừ hợp lý",
      provinceCode: "79",
      districtCode: "760",
    },
    {
      id: IDS.mktLeicaM6,
      sellerId: IDS.sellerUser,
      slug: "leica-m6-ttl-072-black-chrome-suu-tam",
      title: "Leica M6 TTL 0.72 Black Chrome ngoại hình sưu tầm",
      description:
        "Leica M6 TTL bản khung ngắm 0.72 cực kỳ dễ chụp với tiêu cự 35mm và 50mm. Điểm vàng điểm nét sáng rõ tương phản cao, đo sáng TTL chính xác tuyệt đối. Rèm trập vải phẳng đẹp, không rạn nứt. Giao dịch bảo vệ 72h để người mua test thực tế 1 cuộn phim.",
      category: "CAMERA_BODY",
      brand: "Leica",
      modelName: "M6 TTL 0.72",
      conditionGrade: "MINT",
      specs: {
        shutterSpeedAccuracy: "Chuẩn từng nấc từ 1s – 1/1000s, B mượt",
        lightMeterStatus: "Đo sáng TTL chuẩn, LED báo đủ sáng sắc nét",
        opticsCondition: "Viewfinder 0.72 trong vắt, điểm vàng rõ",
        lightSealCondition: "Hoạt động kín sáng hoàn hảo",
        mountType: "Ngàm Leica M",
      },
      priceVnd: 58500000,
      allowPriceOffer: true,
      allowSwap: false,
      preferredSwapItems: null,
      provinceCode: "79",
      districtCode: "770",
    },
    {
      id: IDS.mktContaxT2,
      sellerId: IDS.sellerUser,
      slug: "contax-t2-titanium-silver-carl-zeiss-sonnar",
      title: "Contax T2 Titanium Silver — Carl Zeiss Sonnar 38mm f/2.8",
      description:
        "Máy du lịch cao cấp vỏ Titanium trứ danh với ống kính Carl Zeiss T* 38mm f/2.8 cho chất ảnh nổi khối và màu sắc đặc trưng. AF lấy nét mượt không rung màn, đèn flash đánh sáng đều không cháy tụ. Đã test qua 3 cuộn Portra 400 gần nhất.",
      category: "CAMERA_BODY",
      brand: "Contax",
      modelName: "T2 Titanium",
      conditionGrade: "EXCELLENT",
      specs: {
        shutterSpeedAccuracy: "Auto & P-mode chuẩn xác, màn trập êm",
        lightMeterStatus: "Đo sáng chuẩn trong cả điều kiện ngược sáng",
        opticsCondition: "Thấu kính Zeiss T* sạch đẹp, không trầy coat",
        lightSealCondition: "Mút chắn sáng nguyên bản còn rất tốt",
        mountType: "Ống kính liền 38mm f/2.8",
      },
      priceVnd: 23500000,
      allowPriceOffer: true,
      allowSwap: true,
      preferredSwapItems: "Nhận giao lưu Ricoh GR1v hoặc Nikon 35Ti",
      provinceCode: "01",
      districtCode: "002",
    },
    {
      id: IDS.mktRolleiflex,
      sellerId: IDS.sellerUser,
      slug: "rolleiflex-35f-carl-zeiss-planar-120-tlr",
      title: "Rolleiflex 3.5F Carl Zeiss Planar 75mm f/3.5 (Khổ trung 120)",
      description:
        "Huyền thoại máy hai mắt TLR khổ vuông 6x6cm, trang bị kính Carl Zeiss Planar cho độ nét và chuyển sắc vùng tối tuyệt hảo. Mới được lau dầu căn chỉnh tốc độ chậm (CLA) cuối năm 2025, màn trập Synchro-Compur êm ái ở cả tốc 1s và 1/2s.",
      category: "CAMERA_BODY",
      brand: "Rollei",
      modelName: "Rolleiflex 3.5F Planar",
      conditionGrade: "EXCELLENT",
      specs: {
        shutterSpeedAccuracy: "Mới CLA toàn bộ tốc từ 1s – 1/500s",
        lightMeterStatus: "Đo sáng Selenium còn phản hồi theo nắng",
        opticsCondition: "Viewing & Taking lens sạch sẽ, kính sáng trong",
        lightSealCondition: "Buồng phim khổ 120 kín sáng tuyệt đối",
        mountType: "Khổ phim 120 (6x6cm)",
      },
      priceVnd: 34200000,
      allowPriceOffer: true,
      allowSwap: true,
      preferredSwapItems: "Giao lưu Hasselblad 500C/M hoặc Mamiya 7",
      provinceCode: "79",
      districtCode: "760",
    },
    {
      id: IDS.mktZeiss50,
      sellerId: IDS.sellerUser,
      slug: "carl-zeiss-planar-50mm-f14-t-ngam-cy",
      title: "Ống kính Carl Zeiss Planar T* 50mm f/1.4 ngàm C/Y",
      description:
        "Ống kính tiêu chuẩn nổi tiếng của Contax/Yashica, nổi bật với lớp phủ T* chống lóa cực tốt và bokeh kem mịn. Vòng nét trơn tru, lá khẩu nảy tanh tách không dính dầu. Tặng kèm filter UV và ngàm chuyển cho bạn nào muốn thử.",
      category: "LENS",
      brand: "Carl Zeiss",
      modelName: "Planar T* 50mm f/1.4",
      conditionGrade: "NEAR_MINT",
      specs: {
        shutterSpeedAccuracy: "Vòng khẩu nảy chuẩn từng half-stop f/1.4 – f/16",
        lightMeterStatus: "Hỗ trợ báo khẩu MMJ cho Contax RTS/Aria",
        opticsCondition: "Không mốc rễ, không mù, coat tím T* nguyên vẹn",
        lightSealCondition: "Đủ cap trước sau zin Contax",
        mountType: "Ngàm Contax/Yashica (C/Y)",
      },
      priceVnd: 7400000,
      allowPriceOffer: true,
      allowSwap: false,
      preferredSwapItems: null,
      provinceCode: "01",
      districtCode: "001",
    },
    {
      id: IDS.mktPortraPack,
      sellerId: IDS.sellerUser,
      slug: "combo-5-cuon-kodak-portra-400-35mm-date-xa",
      title: "Combo hộp 5 cuộn Kodak Portra 400 (35mm, 36 kiểu, Date 2027)",
      description:
        "Hàng mới về bảo quản tủ mát chuyên dụng từ lúc nhập kho. Hộp nguyên seal 5 cuộn Kodak Portra 400 định dạng 135 (36 kiểu), hạn sử dụng tháng 09/2027. Tông da ấm mượt, latitude cực rộng, rất dễ chụp cả khi thừa sáng 1–2 stop.",
      category: "FILM_ROLL",
      brand: "Kodak",
      modelName: "Portra 400 (5-Pack 135)",
      conditionGrade: "MINT",
      specs: {
        shutterSpeedAccuracy: "Date sản xuất mới: HSD 09/2027",
        lightMeterStatus: "Bảo quản lạnh 12°C liên tục",
        opticsCondition: "Nguyên hộp 5 cuộn chính hãng Kodak",
        lightSealCondition: "Quy trình tráng màu C-41 phổ thông",
        mountType: "Khổ phim 35mm (36 kiểu/cuộn)",
      },
      priceVnd: 1850000,
      allowPriceOffer: false,
      allowSwap: false,
      preferredSwapItems: null,
      provinceCode: "79",
      districtCode: "765",
    },
    {
      id: IDS.mktContaxFlash,
      sellerId: IDS.sellerUser,
      slug: "den-flash-contax-tla-200-bac-kem-bao-da",
      title: "Đèn Flash rời Contax TLA 200 màu bạc kèm bao da zin",
      description:
        "Đèn flash nhỏ gọn đồng bộ tuyệt vời cho dòng Contax G1/G2 và các máy ảnh có hot-shoe chuẩn. Hồi đèn nhanh, hỗ trợ đánh TTL và chỉnh zoom đầu đèn 28/35/45/90mm. Kèm bao da zin Contax còn đẹp.",
      category: "FLASH_ACCESSORY",
      brand: "Contax",
      modelName: "TLA 200 Silver",
      conditionGrade: "USER_GOOD",
      specs: {
        shutterSpeedAccuracy: "Hồi đèn 4 giây với 2 viên CR2 mới",
        lightMeterStatus: "Hỗ trợ TTL và Manual chuẩn",
        opticsCondition: "Chóa đèn trắng sáng không ố vàng",
        lightSealCondition: "Ngàm hot-shoe chắc chắn",
        mountType: "Hot-shoe Contax G / Universal",
      },
      priceVnd: 3900000,
      allowPriceOffer: true,
      allowSwap: false,
      preferredSwapItems: null,
      provinceCode: "48",
      districtCode: "492",
    },
    {
      id: IDS.mktPatersonTank,
      sellerId: IDS.sellerUser,
      slug: "bo-binh-trang-phim-paterson-super-system-4-2-reel",
      title: "Bộ bình tráng phim buồng tối Paterson Super System 4 (2 Reel)",
      description:
        "Bộ tank tráng phim tại nhà chuẩn mực của Anh Quốc, chứa được 2 cuộn 35mm hoặc 1 cuộn 120 cùng lúc. Đi kèm đủ 2 reel xoắn tự động, que khuấy và nắp đậy kín sáng hoàn hảo. Phù hợp cho các bạn tự học tráng đen trắng D-76 / Rodinal.",
      category: "DARKROOM_GEAR",
      brand: "Paterson",
      modelName: "Super System 4 (PTP115)",
      conditionGrade: "EXCELLENT",
      specs: {
        shutterSpeedAccuracy: "Dung tích 600ml cho tối đa 2 cuộn 135",
        lightMeterStatus: "Reel xoắn trơn mượt không kẹt phim",
        opticsCondition: "Nhựa dày sạch sẽ không bám cặn hóa chất",
        lightSealCondition: "Nắp cao su kín nước khi lắc đảo trộn",
        mountType: "Hỗ trợ khổ 35mm & 120",
      },
      priceVnd: 780000,
      allowPriceOffer: true,
      allowSwap: true,
      preferredSwapItems: "Đổi lấy 2 cuộn Ilford HP5 Plus hoặc Kodak Tri-X 400",
      provinceCode: "79",
      districtCode: "760",
    },
    {
      id: IDS.mktPentaxK1000Customer,
      sellerId: IDS.customerUser,
      slug: "pentax-k1000-smc-pentax-m-50mm-f17-cua-gia-huy",
      title: "Pentax K1000 SE kèm ống kính SMC Pentax-M 50mm f/1.7",
      description:
        "Máy SLR cơ hoàn toàn cho người mới chụp phim, ngoại hình sạch đẹp bọc da nâu SE hiếm gặp. Cơ tốc hoạt động ổn định, đo sáng kim chuẩn, ống kính 50mm f/1.7 sắc nét ngay tại khẩu lớn nhất. Giao dịch bảo vệ 72h tại TP.HCM.",
      category: "CAMERA_BODY",
      brand: "Pentax",
      modelName: "K1000 SE",
      conditionGrade: "EXCELLENT",
      specs: {
        shutterSpeedAccuracy: "Hoạt động ổn định từ 1s – 1/1000s",
        lightMeterStatus: "Kim đo sáng phản hồi tốt",
        opticsCondition: "SMC 50mm f/1.7 trong sạch không mốc",
        lightSealCondition: "Mút chắn sáng mới, không lọt sáng",
        mountType: "Ngàm Pentax K",
      },
      priceVnd: 4200000,
      allowPriceOffer: true,
      allowSwap: true,
      preferredSwapItems: "Muốn đổi lên Olympus OM-1 hoặc Minolta X-700",
      provinceCode: "79",
      districtCode: "760",
    },
  ];

  const sqlLines = [];
  sqlLines.push("BEGIN;");
  sqlLines.push("");

  // 1. IAM USERS
  const usersSeed = [
    {
      id: IDS.customerUser,
      email: "khachhang@analoghub.vn",
      phone: "+84901000101",
      fullName: "Nguyễn Gia Huy",
      avatarKey: avatarKeys.customer,
      style: {
        favoriteFormats: ["FMT_135", "FMT_120"],
        favoriteProcesses: ["C41", "ECN2"],
        preferredColorTones: ["WARM_PASTEL", "CINEMATIC_TUNGSTEN"],
        favoriteCameras: ["Nikon FM2n", "Contax T2"],
        shootingLevel: "ENTHUSIAST",
      },
      roles: ["CUSTOMER"],
    },
    {
      id: IDS.sellerUser,
      email: "nguoiban@analoghub.vn",
      phone: "+84901000102",
      fullName: "Trần Minh Quân",
      avatarKey: avatarKeys.seller,
      style: {
        favoriteFormats: ["FMT_135", "FMT_120"],
        favoriteProcesses: ["C41", "BW"],
        preferredColorTones: ["FINE_GRAIN_BW"],
        favoriteCameras: ["Leica M6", "Rolleiflex 3.5F"],
        shootingLevel: "COLLECTOR",
      },
      roles: ["CUSTOMER"],
    },
    {
      id: IDS.labOwnerUser,
      email: "labowner@analoghub.vn",
      phone: "+84901000103",
      fullName: "Lê Hoàng Nam",
      avatarKey: avatarKeys.labOwner,
      style: {
        favoriteFormats: ["FMT_135", "FMT_120"],
        favoriteProcesses: ["C41", "ECN2", "BW", "E6"],
        preferredColorTones: ["WARM_PASTEL"],
        favoriteCameras: ["Hasselblad 500C/M"],
        shootingLevel: "LAB_TECHNICIAN",
      },
      roles: ["CUSTOMER", "LAB_OWNER"],
    },
    {
      id: IDS.expertUser,
      email: "chuyengia@analoghub.vn",
      phone: "+84901000104",
      fullName: "Phạm Thanh Tùng",
      avatarKey: avatarKeys.expert,
      style: {
        favoriteFormats: ["FMT_135", "FMT_120", "FMT_SHEET"],
        favoriteProcesses: ["BW", "ECN2", "C41"],
        preferredColorTones: ["HIGH_CONTRAST_BW"],
        favoriteCameras: ["Nikon F3", "Mamiya RB67"],
        shootingLevel: "EXPERT",
      },
      roles: ["CUSTOMER", "EXPERT"],
    },
    {
      id: IDS.adminUser,
      email: "admin@analoghub.vn",
      phone: "+84901000105",
      fullName: "Quản trị viên AnalogHub",
      avatarKey: avatarKeys.admin,
      style: {},
      roles: ["CUSTOMER", "ADMIN"],
    },
  ];

  for (const u of usersSeed) {
    sqlLines.push(`
INSERT INTO iam_users (id, email, phone_number, password_hash, full_name, avatar_key, account_status, auth_provider, style_preferences, deleted_at, version)
VALUES (${sqlStr(u.id)}, ${sqlStr(u.email)}, ${sqlStr(u.phone)}, ${sqlStr(BCRYPT_ANALOG_123)}, ${sqlStr(u.fullName)}, ${sqlStr(u.avatarKey)}, 'ACTIVE', 'LOCAL', ${sqlJson(u.style)}, NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  phone_number = EXCLUDED.phone_number,
  password_hash = EXCLUDED.password_hash,
  full_name = EXCLUDED.full_name,
  avatar_key = EXCLUDED.avatar_key,
  account_status = 'ACTIVE',
  deleted_at = NULL,
  style_preferences = EXCLUDED.style_preferences;`);
    for (const r of u.roles) {
      sqlLines.push(`
INSERT INTO iam_user_roles (id, user_id, role_id, granted_at, version)
SELECT gen_random_uuid(), ${sqlStr(u.id)}, id, now(), 0 FROM iam_roles WHERE code = ${sqlStr(r)}
ON CONFLICT (user_id, role_id) DO NOTHING;`);
    }
  }

  // Addresses
  sqlLines.push(`
INSERT INTO iam_user_addresses (id, user_id, recipient_name, recipient_phone, full_address, ward_code, district_code, province_code, latitude, longitude, is_default, version)
VALUES
(${sqlStr(IDS.addrCustomerHcm)}, ${sqlStr(IDS.customerUser)}, 'Nguyễn Gia Huy', '+84901000101', '72 Nguyễn Đình Chiểu, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh', '001', '760', '79', 10.7865, 106.6989, true, 0),
(${sqlStr(IDS.addrCustomerHn)}, ${sqlStr(IDS.customerUser)}, 'Nguyễn Gia Huy (Hà Nội)', '+84901000101', '14 Đội Cấn, Phường Đội Cấn, Quận Ba Đình, Hà Nội', '002', '001', '01', 21.0358, 105.8266, false, 0),
(${sqlStr(IDS.addrSellerHcm)}, ${sqlStr(IDS.sellerUser)}, 'Trần Minh Quân', '+84901000102', '210 Võ Văn Tần, Phường 5, Quận 3, TP. Hồ Chí Minh', '003', '770', '79', 10.7735, 106.6889, true, 0)
ON CONFLICT (id) DO UPDATE SET
  full_address = EXCLUDED.full_address,
  district_code = EXCLUDED.district_code,
  province_code = EXCLUDED.province_code,
  is_default = EXCLUDED.is_default;`);

  // 2. Service Categories & Additional Film Stocks
  sqlLines.push(`
INSERT INTO cfg_service_categories (id, code, name, category_group, description, display_order, is_active, version)
VALUES
('11110001-0000-4000-8000-000000000001', 'DEV_SCAN_C41', 'Tráng & Scan màu C-41', 'DEVELOPING', 'Quy trình tráng phim âm bản màu phổ thông kèm scan ảnh số', 1, true, 0),
('11110001-0000-4000-8000-000000000002', 'DEV_SCAN_ECN2', 'Tráng & Scan phim điện ảnh ECN-2', 'DEVELOPING', 'Rửa lớp than Remjet thủ công và tráng quy trình ECN-2 chuẩn điện ảnh', 2, true, 0),
('11110001-0000-4000-8000-000000000003', 'DEV_SCAN_BW', 'Tráng & Scan Đen trắng thủ công', 'DEVELOPING', 'Tráng cuộn đơn bằng thuốc D-76 / Rodinal tùy biến theo ISO', 3, true, 0),
('11110001-0000-4000-8000-000000000004', 'DEV_SCAN_E6', 'Tráng & Scan dương bản E-6', 'DEVELOPING', 'Tráng phim slide dương bản E-6 chuẩn nhiệt độ', 4, true, 0),
('11110001-0000-4000-8000-000000000005', 'DEV_ONLY', 'Chỉ tráng giữ phim gốc', 'DEVELOPING', 'Chỉ tráng hóa chất và cắt sleeve bảo quản phim gốc', 5, true, 0)
ON CONFLICT (code) DO NOTHING;`);

  sqlLines.push(`
UPDATE lab_film_stock_catalog SET color_balance = 'Ấm áp, dịu da (Daylight)', grain_level = 'Mịn vừa', characteristic_tags = '["ấm áp","nắng đẹp","đời thường"]'::jsonb WHERE code = 'KODAK_GOLD_200';
UPDATE lab_film_stock_catalog SET color_balance = 'Trung tính ấm, chuyển sắc chân dung mượt', grain_level = 'Siêu mịn', characteristic_tags = '["chân dung","ánh sáng tự nhiên","đa dụng"]'::jsonb WHERE code = 'KODAK_PORTRA_400';
UPDATE lab_film_stock_catalog SET color_balance = 'Tươi tắn, hơi rực xanh vàng', grain_level = 'Trung bình', characteristic_tags = '["du lịch","đường phố","tiết kiệm"]'::jsonb WHERE code = 'KODAK_ULTRAMAX_400';
UPDATE lab_film_stock_catalog SET color_balance = 'Hoài cổ ngả xanh dịu (Fuji tone)', grain_level = 'Mịn vừa', characteristic_tags = '["nhẹ nhàng","phong cảnh","hoài cổ"]'::jsonb WHERE code = 'FUJI_C200';
UPDATE lab_film_stock_catalog SET color_balance = 'Xanh lá và đỏ nổi khối tương phản tốt', grain_level = 'Trung bình', characteristic_tags = '["đường phố","trời râm","ban chiều"]'::jsonb WHERE code = 'FUJI_SUPERIA_400';
UPDATE lab_film_stock_catalog SET color_balance = 'Đen trắng giàu chi tiết vùng tối', grain_level = 'Hạt cổ điển đẹp', characteristic_tags = '["đen trắng","đẩy sáng tốt","đời thường"]'::jsonb WHERE code = 'ILFORD_HP5_PLUS';
UPDATE lab_film_stock_catalog SET color_balance = 'Tông điện ảnh trung tính chuẩn Daylight', grain_level = 'Siêu mịn (ECN-2)', characteristic_tags = '["điện ảnh","ngược sáng","ECN-2"]'::jsonb WHERE code = 'KODAK_VISION3_250D';
UPDATE lab_film_stock_catalog SET color_balance = 'Lạnh điện ảnh, quầng halation đỏ ở đèn neon', grain_level = 'Mịn', characteristic_tags = '["ban đêm","đèn neon","điện ảnh"]'::jsonb WHERE code = 'CINESTILL_800T';

INSERT INTO lab_film_stock_catalog (id, code, brand, name, iso, film_format, process_type, color_balance, grain_level, characteristic_tags, version)
VALUES
(${sqlStr(IDS.stockPortra160_120)}, 'KODAK_PORTRA_160_120', 'Kodak', 'Kodak Portra 160 (Khổ 120)', 160, 'FMT_120', 'C41', 'Tông da dịu mịn chuẩn studio & ngoại cảnh nắng đẹp', 'Cực mịn', '["khổ 120","chân dung","nắng đẹp"]'::jsonb, 0),
(${sqlStr(IDS.stockDelta3200)}, 'ILFORD_DELTA_3200', 'Ilford', 'Ilford Delta 3200 (Đen trắng đêm)', 3200, 'FMT_135', 'BW', 'Đen trắng độ nhạy cực cao cho sân khấu & phố đêm', 'Hạt gai nghệ thuật', '["đen trắng","thiếu sáng","ban đêm"]'::jsonb, 0),
(${sqlStr(IDS.stockProvia100f)}, 'FUJI_PROVIA_100F', 'Fujifilm', 'Fujifilm Provia 100F (Slide E-6)', 100, 'FMT_135', 'E6', 'Phim dương bản màu sắc trung thực, dải chuyển tinh tế', 'Siêu mịn', '["dương bản E-6","phong cảnh","màu trung thực"]'::jsonb, 0),
(${sqlStr(IDS.stockEktar100)}, 'KODAK_EKTAR_100', 'Kodak', 'Kodak Ektar 100', 100, 'FMT_135', 'C41', 'Màu sắc rực rỡ, độ bão hòa cao cho phong cảnh', 'Mịn nhất thế giới 35mm', '["phong cảnh","màu rực rỡ","nắng gắt"]'::jsonb, 0)
ON CONFLICT (code) DO NOTHING;`);

  // 3. Film Labs, Members, Packages, Capacities
  const hours = {
    "Thứ 2 – Thứ 6": "08:30 – 20:00",
    "Thứ 7 – Chủ nhật": "09:00 – 19:00",
  };
  for (const lab of labsData) {
    sqlLines.push(`
INSERT INTO lab_film_labs (id, owner_user_id, slug, name, bio, phone, full_address, district_code, province_code, latitude, longitude, operating_hours, status, avg_rating, review_count, version)
VALUES (${sqlStr(lab.id)}, ${sqlStr(IDS.labOwnerUser)}, ${sqlStr(lab.slug)}, ${sqlStr(lab.name)}, ${sqlStr(lab.bio)}, ${sqlStr(lab.phone)}, ${sqlStr(lab.fullAddress)}, ${sqlStr(lab.districtCode)}, ${sqlStr(lab.provinceCode)}, ${lab.lat}, ${lab.lon}, ${sqlJson(hours)}, 'ACTIVE', ${lab.rating}, ${lab.reviews}, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  bio = EXCLUDED.bio,
  full_address = EXCLUDED.full_address,
  district_code = EXCLUDED.district_code,
  province_code = EXCLUDED.province_code,
  latitude = EXCLUDED.latitude,
  longitude = EXCLUDED.longitude,
  operating_hours = EXCLUDED.operating_hours,
  status = 'ACTIVE',
  avg_rating = EXCLUDED.avg_rating,
  review_count = EXCLUDED.review_count;

INSERT INTO lab_members (id, lab_id, user_id, member_role, is_active, version)
VALUES (gen_random_uuid(), ${sqlStr(lab.id)}, ${sqlStr(IDS.labOwnerUser)}, 'OWNER', true, 0)
ON CONFLICT (lab_id, user_id) DO NOTHING;`);
  }

  const packagesData = [
    // Lab 1 (Nang Film Lab)
    { id: IDS.pkg1_1, labId: IDS.lab1, cat: "DEV_SCAN_C41", name: "Tráng & Scan màu 35mm Tiêu chuẩn (Noritsu 2000px)", fmt: "FMT_135", proc: "C41", res: "STD_2000", price: 60000, hrs: 12 },
    { id: IDS.pkg1_2, labId: IDS.lab1, cat: "DEV_SCAN_C41", name: "Tráng & Scan màu 35mm Độ nét cao (Noritsu 4000px)", fmt: "FMT_135", proc: "C41", res: "HIGH_4000", price: 90000, hrs: 16 },
    { id: IDS.pkg1_3, labId: IDS.lab1, cat: "DEV_SCAN_ECN2", name: "Tráng phim điện ảnh ECN-2 & Tẩy lớp than Remjet", fmt: "FMT_135", proc: "ECN2", res: "HIGH_4000", price: 110000, hrs: 24 },
    { id: IDS.pkg1_4, labId: IDS.lab1, cat: "DEV_SCAN_C41", name: "Tráng & Scan khổ trung 120 Pro (TIFF 16-bit)", fmt: "FMT_120", proc: "C41", res: "ULTRA_TIFF_6000", price: 150000, hrs: 24 },
    // Lab 2 (Buong Toi Sai Gon)
    { id: IDS.pkg2_1, labId: IDS.lab2, cat: "DEV_SCAN_ECN2", name: "Tráng & Scan ECN-2 điện ảnh chuẩn Vision3 (4000px)", fmt: "FMT_135", proc: "ECN2", res: "HIGH_4000", price: 105000, hrs: 24 },
    { id: IDS.pkg2_2, labId: IDS.lab2, cat: "DEV_SCAN_BW", name: "Tráng Đen trắng thủ công D-76 & Scan độ nét cao", fmt: "FMT_135", proc: "BW", res: "HIGH_4000", price: 95000, hrs: 24 },
    { id: IDS.pkg2_3, labId: IDS.lab2, cat: "DEV_SCAN_C41", name: "Tráng & Scan C-41 35mm Tiêu chuẩn", fmt: "FMT_135", proc: "C41", res: "STD_2000", price: 65000, hrs: 18 },
    // Lab 3 (Zone 5 Analog - HN)
    { id: IDS.pkg3_1, labId: IDS.lab3, cat: "DEV_SCAN_C41", name: "Tráng & Scan 35mm màu Portra (Noritsu HS-1800)", fmt: "FMT_135", proc: "C41", res: "HIGH_4000", price: 85000, hrs: 18 },
    { id: IDS.pkg3_2, labId: IDS.lab3, cat: "DEV_SCAN_BW", name: "Tráng Đen trắng khổ 120 & Scan TIFF 16-bit", fmt: "FMT_120", proc: "BW", res: "ULTRA_TIFF_6000", price: 165000, hrs: 30 },
    { id: IDS.pkg3_3, labId: IDS.lab3, cat: "DEV_SCAN_E6", name: "Tráng phim dương bản E-6 Slide chuẩn màu", fmt: "FMT_135", proc: "E6", res: "HIGH_4000", price: 185000, hrs: 48 },
    // Lab 4 (Ho Guom Film House)
    { id: IDS.pkg4_1, labId: IDS.lab4, cat: "DEV_SCAN_C41", name: "Tráng & Scan 35mm Frontier SP-3000 Tiêu chuẩn", fmt: "FMT_135", proc: "C41", res: "STD_2000", price: 55000, hrs: 16 },
    { id: IDS.pkg4_2, labId: IDS.lab4, cat: "DEV_SCAN_ECN2", name: "Tráng & Scan 35mm ECN-2 lấy nhanh", fmt: "FMT_135", proc: "ECN2", res: "HIGH_4000", price: 120000, hrs: 24 },
    // Lab 5 (Song Han Film Lab - DN)
    { id: IDS.pkg5_1, labId: IDS.lab5, cat: "DEV_SCAN_C41", name: "Tráng & Scan màu 35mm Frontier SP-3000", fmt: "FMT_135", proc: "C41", res: "STD_2000", price: 60000, hrs: 20 },
    { id: IDS.pkg5_2, labId: IDS.lab5, cat: "DEV_SCAN_BW", name: "Tráng Đen trắng 135/120 & Scan độ nét cao", fmt: "FMT_120", proc: "BW", res: "HIGH_4000", price: 140000, hrs: 28 },
  ];

  for (const p of packagesData) {
    sqlLines.push(`
INSERT INTO lab_service_packages (id, lab_id, category_code, name, film_format, process_type, scan_resolution, unit_price_vnd, estimated_hours, is_active, version)
VALUES (${sqlStr(p.id)}, ${sqlStr(p.labId)}, ${sqlStr(p.cat)}, ${sqlStr(p.name)}, ${sqlStr(p.fmt)}, ${sqlStr(p.proc)}, ${sqlStr(p.res)}, ${p.price}, ${p.hrs}, true, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  unit_price_vnd = EXCLUDED.unit_price_vnd,
  estimated_hours = EXCLUDED.estimated_hours,
  is_active = true;`);
  }

  for (const lab of labsData) {
    for (const proc of lab.processes) {
      sqlLines.push(`
INSERT INTO lab_capacity_rules (id, lab_id, process_type, max_daily_rolls, current_queued_rolls, base_turnaround_hours, penalty_hours_per_batch, is_accepting_orders, version)
VALUES (gen_random_uuid(), ${sqlStr(lab.id)}, ${sqlStr(proc)}, 40, 6, ${lab.turnaround}, 4, true, 0)
ON CONFLICT (lab_id, process_type) DO UPDATE SET
  is_accepting_orders = true,
  base_turnaround_hours = EXCLUDED.base_turnaround_hours;`);
    }
  }

  // 4. Lab Orders + Workflow Rolls for khachhang@analoghub.vn
  sqlLines.push(`
INSERT INTO bkg_lab_orders (id, order_code, customer_id, lab_id, status, fulfillment_in, fulfillment_out, negative_handling_policy, total_rolls, subtotal_vnd, delivery_fee_vnd, discount_vnd, total_amount_vnd, estimated_completion_at, created_at, version)
VALUES
(${sqlStr(IDS.labOrderCompleted)}, 'LAB-20261124-001', ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.lab1)}, 'COMPLETED', 'SELF_DROP_OFF', 'SELF_PICKUP_NEGATIVE', 'HOLD_30_DAYS', 2, 200000, 0, 0, 200000, now() - interval '3 days', now() - interval '5 days', 0),
(${sqlStr(IDS.labOrderProcessing)}, 'LAB-20261127-012', ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.lab2)}, 'IN_LAB_PROCESSING', 'PICKUP_DELIVERY', 'DIGITAL_ONLY', 'HOLD_30_DAYS', 1, 105000, 30000, 0, 135000, now() + interval '12 hours', now() - interval '14 hours', 0),
(${sqlStr(IDS.labOrderWaitingFilm)}, 'LAB-20261128-029', ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.lab1)}, 'PAID_WAITING_FILM', 'SELF_DROP_OFF', 'DIGITAL_ONLY', 'HOLD_30_DAYS', 1, 90000, 0, 0, 90000, now() + interval '24 hours', now() - interval '2 hours', 0)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  total_amount_vnd = EXCLUDED.total_amount_vnd;

INSERT INTO bkg_lab_order_items (id, order_id, service_package_id, film_stock_id, package_name_snapshot, film_format, process_type, scan_resolution, roll_quantity, unit_price_snapshot_vnd, push_pull_stops, special_instructions)
VALUES
(${sqlStr(IDS.labOrderItem1)}, ${sqlStr(IDS.labOrderCompleted)}, ${sqlStr(IDS.pkg1_2)}, (SELECT id FROM lab_film_stock_catalog WHERE code = 'KODAK_PORTRA_400'), 'Tráng & Scan màu 35mm Độ nét cao (Noritsu 4000px)', 'FMT_135', 'C41', 'HIGH_4000', 1, 90000, 0, 'Ưu tiên tông da dịu ấm, giữ chi tiết vùng mây'),
(${sqlStr(IDS.labOrderItem2)}, ${sqlStr(IDS.labOrderCompleted)}, ${sqlStr(IDS.pkg1_3)}, (SELECT id FROM lab_film_stock_catalog WHERE code = 'CINESTILL_800T'), 'Tráng phim điện ảnh ECN-2 & Tẩy lớp than Remjet', 'FMT_135', 'ECN2', 'HIGH_4000', 1, 110000, 0, 'Cuộn chụp phố đêm Quận 1'),
(${sqlStr(IDS.labOrderItem3)}, ${sqlStr(IDS.labOrderProcessing)}, ${sqlStr(IDS.pkg2_1)}, (SELECT id FROM lab_film_stock_catalog WHERE code = 'KODAK_VISION3_250D'), 'Tráng & Scan ECN-2 điện ảnh chuẩn Vision3 (4000px)', 'FMT_135', 'ECN2', 'HIGH_4000', 1, 105000, 1, 'Nhờ Push +1 stop vì mình đo sáng ở ISO 500'),
(${sqlStr(IDS.labOrderItem4)}, ${sqlStr(IDS.labOrderWaitingFilm)}, ${sqlStr(IDS.pkg1_2)}, (SELECT id FROM lab_film_stock_catalog WHERE code = 'ILFORD_HP5_PLUS'), 'Tráng & Scan màu 35mm Độ nét cao (Noritsu 4000px)', 'FMT_135', 'C41', 'HIGH_4000', 1, 90000, 0, 'Chiều nay mình ghé trực tiếp quầy gửi cuộn phim')
ON CONFLICT (id) DO NOTHING;

INSERT INTO wfl_film_rolls (id, order_id, order_item_id, lab_id, customer_id, roll_code, qr_checkin_token_hash, film_format, process_type, scan_resolution, push_pull_stops, status, is_blank_roll, checked_in_at, sla_deadline_at, completed_at)
VALUES
(${sqlStr(IDS.wflRoll1)}, ${sqlStr(IDS.labOrderCompleted)}, ${sqlStr(IDS.labOrderItem1)}, ${sqlStr(IDS.lab1)}, ${sqlStr(IDS.customerUser)}, 'AH-ROLL-2026-001', 'qr_hash_roll_001_seed', 'FMT_135', 'C41', 'HIGH_4000', 0, 'COMPLETED', false, now() - interval '4 days', now() - interval '3 days', now() - interval '3 days'),
(${sqlStr(IDS.wflRoll2)}, ${sqlStr(IDS.labOrderCompleted)}, ${sqlStr(IDS.labOrderItem2)}, ${sqlStr(IDS.lab1)}, ${sqlStr(IDS.customerUser)}, 'AH-ROLL-2026-002', 'qr_hash_roll_002_seed', 'FMT_135', 'ECN2', 'HIGH_4000', 0, 'COMPLETED', false, now() - interval '4 days', now() - interval '3 days', now() - interval '3 days'),
(${sqlStr(IDS.wflRoll3)}, ${sqlStr(IDS.labOrderProcessing)}, ${sqlStr(IDS.labOrderItem3)}, ${sqlStr(IDS.lab2)}, ${sqlStr(IDS.customerUser)}, 'AH-ROLL-2026-003', 'qr_hash_roll_003_seed', 'FMT_135', 'ECN2', 'HIGH_4000', 1, 'DEVELOPING', false, now() - interval '6 hours', now() + interval '12 hours', NULL),
(${sqlStr(IDS.wflRoll4)}, ${sqlStr(IDS.labOrderWaitingFilm)}, ${sqlStr(IDS.labOrderItem4)}, ${sqlStr(IDS.lab1)}, ${sqlStr(IDS.customerUser)}, 'AH-ROLL-2026-004', 'qr_hash_roll_004_seed', 'FMT_135', 'C41', 'HIGH_4000', 0, 'AWAITING_CHECKIN', false, NULL, now() + interval '24 hours', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO lab_reviews (id, lab_id, customer_id, order_id, rating, comment, moderation_status)
VALUES
('b3000001-0000-4000-8000-000000000001', ${sqlStr(IDS.lab1)}, ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.labOrderCompleted)}, 5, 'Màu da cuộn Portra 400 scan trên Noritsu HS-1800 rất dịu và sạch bụi, trả ảnh đúng hẹn!', 'PUBLISHED')
ON CONFLICT (order_id) DO NOTHING;`);

  // 5. Digital Archive (2 Albums, 2 Rolls, 10 Frames with real MinIO objects)
  sqlLines.push(`
INSERT INTO arc_albums (id, owner_user_id, title, description, visibility, version)
VALUES
(${sqlStr(IDS.albumDalat)}, ${sqlStr(IDS.customerUser)}, 'Đà Lạt Mùa Sương 2026', 'Chuyến đi cuối thu chụp bằng Nikon FM2n và Kodak Portra 400.', 'PRIVATE', 0),
(${sqlStr(IDS.albumSaigon)}, ${sqlStr(IDS.customerUser)}, 'Đêm Sài Gòn Neon', 'Thử nghiệm CineStill 800T dưới ánh đèn đường phố đêm Quận 1.', 'PUBLIC_COMMUNITY', 0)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description;

INSERT INTO arc_rolls (id, owner_user_id, album_id, source_film_roll_id, source_order_id, source_lab_id, film_stock_id, roll_title, camera_model, lens_model, shot_iso, shot_date, process_type, scan_scanner_model, contact_sheet_s3_key, frame_count, total_size_bytes, raw_expires_at, version)
VALUES
(${sqlStr(IDS.arcRoll1)}, ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.albumDalat)}, ${sqlStr(IDS.wflRoll1)}, ${sqlStr(IDS.labOrderCompleted)}, ${sqlStr(IDS.lab1)}, (SELECT id FROM lab_film_stock_catalog WHERE code = 'KODAK_PORTRA_400'), 'Đà Lạt sương sớm — Kodak Portra 400', 'Nikon FM2n Chrome', 'Nikkor 50mm f/1.4 AI-S', 400, CURRENT_DATE - 7, 'C41', 'NORITSU_HS1800', ${sqlStr(roll1ContactKey)}, 6, ${roll1TotalBytes}, now() + interval '24 days', 0),
(${sqlStr(IDS.arcRoll2)}, ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.albumSaigon)}, ${sqlStr(IDS.wflRoll2)}, ${sqlStr(IDS.labOrderCompleted)}, ${sqlStr(IDS.lab1)}, (SELECT id FROM lab_film_stock_catalog WHERE code = 'CINESTILL_800T'), 'Phố đêm Quận 1 — CineStill 800T', 'Contax T2 Titanium', 'Carl Zeiss Sonnar 38mm f/2.8', 800, CURRENT_DATE - 5, 'ECN2', 'FRONTIER_SP3000', ${sqlStr(roll2ContactKey)}, 4, ${roll2TotalBytes}, now() + interval '24 days', 0)
ON CONFLICT (id) DO UPDATE SET
  contact_sheet_s3_key = EXCLUDED.contact_sheet_s3_key,
  frame_count = EXCLUDED.frame_count,
  total_size_bytes = EXCLUDED.total_size_bytes,
  raw_expires_at = EXCLUDED.raw_expires_at;`);

  const r1Statuses = ["GOOD", "GOOD", "LIGHT_LEAK", "GOOD", "UNDEREXPOSED", "GOOD"];
  const r1Notes = [
    "Nắng sớm xuyên qua rừng thông hồ Tuyền Lâm",
    "Mặt hồ phủ sương trắng lúc 6 giờ sáng",
    "Quán cà phê gỗ góc phố vắng, có vệt sáng ấm nhẹ",
    "Chiếc Vespa cổ dựng trước cửa tiệm bánh",
    "Cơn mưa phùn qua khung cửa sổ kính",
    "Hoàng hôn đồi thông nhìn từ phía tây",
  ];
  for (let i = 0; i < roll1FramesMeta.length; i++) {
    const f = roll1FramesMeta[i];
    const fId = frameUuid(1, f.n);
    sqlLines.push(`
INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES (${sqlStr(fId)}, ${sqlStr(IDS.arcRoll1)}, ${sqlStr(IDS.customerUser)}, ${f.n}, ${sqlStr(f.kOrig)}, ${sqlStr(f.kWeb)}, ${sqlStr(f.kThumb)}, 1200, 800, ${f.sizeBytes}, ${sqlStr(f.sha256)}, ${sqlStr(r1Statuses[i])}, ${88 - i * 2}, ${sqlJson({ aperture: i % 2 === 0 ? "f/2.8" : "f/4", shutterSpeed: "1/250s", notes: r1Notes[i] })}, ${i === 0 || i === 2 || i === 5}, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;`);
  }

  const r2Statuses = ["GOOD", "GOOD", "UNDEREXPOSED", "GOOD"];
  const r2Notes = [
    "Bảng hiệu neon phản chiếu trên mặt đường sau mưa",
    "Quán phở đêm góc ngã tư sáng ấm",
    "Cầu vượt ánh đèn vàng cao áp",
    "Vệt đèn xe phơi sáng 1/4s cầm tay",
  ];
  for (let i = 0; i < roll2FramesMeta.length; i++) {
    const f = roll2FramesMeta[i];
    const fId = frameUuid(2, f.n);
    sqlLines.push(`
INSERT INTO arc_frames (id, archive_roll_id, owner_user_id, frame_number, s3_key_original, s3_key_web, s3_key_thumb, width_px, height_px, size_bytes, sha256_checksum, qc_status, qc_overall_score, exif_metadata, is_favorite, version)
VALUES (${sqlStr(fId)}, ${sqlStr(IDS.arcRoll2)}, ${sqlStr(IDS.customerUser)}, ${f.n}, ${sqlStr(f.kOrig)}, ${sqlStr(f.kWeb)}, ${sqlStr(f.kThumb)}, 1200, 800, ${f.sizeBytes}, ${sqlStr(f.sha256)}, ${sqlStr(r2Statuses[i])}, ${86 - i * 3}, ${sqlJson({ aperture: "f/2.8", shutterSpeed: i === 3 ? "1/4s" : "1/60s", notes: r2Notes[i] })}, ${i === 0}, 0)
ON CONFLICT (id) DO UPDATE SET
  s3_key_original = EXCLUDED.s3_key_original,
  s3_key_web = EXCLUDED.s3_key_web,
  s3_key_thumb = EXCLUDED.s3_key_thumb,
  size_bytes = EXCLUDED.size_bytes,
  sha256_checksum = EXCLUDED.sha256_checksum;`);
  }

  // 6. Marketplace Listings, Images, Offers, Orders + Escrow
  for (const m of listingsData) {
    sqlLines.push(`
INSERT INTO mkt_listings (id, seller_user_id, slug, title, description, category, brand, model_name, condition_grade, technical_specs, price_vnd, allow_price_offer, allow_swap, preferred_swap_items, province_code, district_code, status, expires_at, deleted_at, version)
VALUES (${sqlStr(m.id)}, ${sqlStr(m.sellerId)}, ${sqlStr(m.slug)}, ${sqlStr(m.title)}, ${sqlStr(m.description)}, ${sqlStr(m.category)}, ${sqlStr(m.brand)}, ${sqlStr(m.modelName)}, ${sqlStr(m.conditionGrade)}, ${sqlJson(m.specs)}, ${m.priceVnd}, ${m.allowPriceOffer}, ${m.allowSwap}, ${sqlStr(m.preferredSwapItems)}, ${sqlStr(m.provinceCode)}, ${sqlStr(m.districtCode)}, 'PUBLISHED', now() + interval '30 days', NULL, 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  condition_grade = EXCLUDED.condition_grade,
  price_vnd = EXCLUDED.price_vnd,
  status = 'PUBLISHED',
  expires_at = now() + interval '30 days',
  deleted_at = NULL;

DELETE FROM mkt_listing_images WHERE listing_id = ${sqlStr(m.id)};`);

    const photos = mktUploadedById[m.id] || [];
    photos.forEach((p, idx) => {
      sqlLines.push(`
INSERT INTO mkt_listing_images (id, listing_id, s3_key, sort_order)
VALUES (gen_random_uuid(), ${sqlStr(m.id)}, ${sqlStr(p.key)}, ${idx});`);
    });
  }

  // Marketplace Offers
  sqlLines.push(`
INSERT INTO mkt_offers (id, listing_id, buyer_user_id, seller_user_id, offer_type, offered_price_vnd, swap_item_description, status, expires_at, created_at, version)
VALUES
(${sqlStr(IDS.offerToCustomerListing)}, ${sqlStr(IDS.mktPentaxK1000Customer)}, ${sqlStr(IDS.sellerUser)}, ${sqlStr(IDS.customerUser)}, 'PRICE', 3900000, NULL, 'PENDING', now() + interval '48 hours', now() - interval '2 hours', 0),
(${sqlStr(IDS.offerFromCustomerOnNikon)}, ${sqlStr(IDS.mktNikonFm2n)}, ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.sellerUser)}, 'PRICE', 8400000, NULL, 'PENDING', now() + interval '48 hours', now() - interval '6 hours', 0)
ON CONFLICT (id) DO UPDATE SET status = 'PENDING', expires_at = now() + interval '48 hours';`);

  // Marketplace Orders + Payments + Escrow Holds (for khachhang@analoghub.vn)
  sqlLines.push(`
INSERT INTO mkt_orders (id, order_code, buyer_user_id, seller_user_id, accepted_offer_id, order_type, item_total_vnd, shipping_fee_vnd, total_payable_vnd, status, inspection_deadline_at, created_at, version)
VALUES
(${sqlStr(IDS.mktOrderInspecting)}, 'MKT-20261127-108', ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.sellerUser)}, NULL, 'STANDARD_PURCHASE', 3900000, 35000, 3935000, 'DELIVERED_INSPECTING', now() + interval '56 hours', now() - interval '16 hours', 0),
(${sqlStr(IDS.mktOrderCompleted)}, 'MKT-20261115-042', ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.sellerUser)}, NULL, 'STANDARD_PURCHASE', 1850000, 35000, 1885000, 'COMPLETED', now() - interval '8 days', now() - interval '12 days', 0)
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  inspection_deadline_at = EXCLUDED.inspection_deadline_at;

DELETE FROM mkt_order_items WHERE market_order_id IN (${sqlStr(IDS.mktOrderInspecting)}, ${sqlStr(IDS.mktOrderCompleted)});
INSERT INTO mkt_order_items (id, market_order_id, listing_id, title_snapshot, agreed_price_vnd)
VALUES
(gen_random_uuid(), ${sqlStr(IDS.mktOrderInspecting)}, ${sqlStr(IDS.mktContaxFlash)}, 'Đèn Flash rời Contax TLA 200 màu bạc kèm bao da zin', 3900000),
(gen_random_uuid(), ${sqlStr(IDS.mktOrderCompleted)}, ${sqlStr(IDS.mktPortraPack)}, 'Combo hộp 5 cuộn Kodak Portra 400 (35mm, 36 kiểu, Date 2027)', 1850000);

INSERT INTO mkt_seller_reviews (id, market_order_id, reviewer_user_id, seller_user_id, rating, item_as_described, comment)
VALUES ('e3000001-0000-4000-8000-000000000001', ${sqlStr(IDS.mktOrderCompleted)}, ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.sellerUser)}, 5, true, 'Hộp phim date xa đúng mô tả, đóng gói xốp cẩn thận giao nhanh trong buổi chiều.')
ON CONFLICT (market_order_id) DO NOTHING;`);

  // 7. Wallets, Transactions, Escrow Holds & Ledger Entries
  sqlLines.push(`
INSERT INTO pay_wallets (id, owner_user_id, wallet_type, available_balance_vnd, locked_balance_vnd, currency, version)
VALUES
(${sqlStr(IDS.walletCustomer)}, ${sqlStr(IDS.customerUser)}, 'USER_WALLET', 3500000.00, 0.00, 'VND', 0),
(${sqlStr(IDS.walletSeller)}, ${sqlStr(IDS.sellerUser)}, 'USER_WALLET', 12450000.00, 0.00, 'VND', 0),
(${sqlStr(IDS.walletLabOwner)}, ${sqlStr(IDS.labOwnerUser)}, 'LAB_WALLET', 8600000.00, 0.00, 'VND', 0),
(${sqlStr(IDS.walletExpert)}, ${sqlStr(IDS.expertUser)}, 'USER_WALLET', 1800000.00, 0.00, 'VND', 0),
(${sqlStr(IDS.walletAdmin)}, ${sqlStr(IDS.adminUser)}, 'USER_WALLET', 0.00, 0.00, 'VND', 0)
ON CONFLICT (owner_user_id) DO UPDATE SET
  available_balance_vnd = EXCLUDED.available_balance_vnd,
  locked_balance_vnd = EXCLUDED.locked_balance_vnd;

INSERT INTO pay_transactions (id, txn_code, payer_user_id, payment_purpose, reference_id, gateway_provider, gateway_txn_no, amount_vnd, status, expires_at, paid_at, version)
VALUES
(${sqlStr(IDS.txnMktInspect)}, 'TXN-MKT-20261127-108', ${sqlStr(IDS.customerUser)}, 'MARKETPLACE_ORDER', ${sqlStr(IDS.mktOrderInspecting)}, 'INTERNAL_WALLET', 'INT-108', 3935000.00, 'SUCCEEDED', now() - interval '15 hours', now() - interval '16 hours', 0),
(${sqlStr(IDS.txnMktComplete)}, 'TXN-MKT-20261115-042', ${sqlStr(IDS.customerUser)}, 'MARKETPLACE_ORDER', ${sqlStr(IDS.mktOrderCompleted)}, 'VNPAY', 'VNP14599812', 1885000.00, 'SUCCEEDED', now() - interval '11 days', now() - interval '12 days', 0),
(${sqlStr(IDS.txnLabComplete)}, 'TXN-LAB-20261124-001', ${sqlStr(IDS.customerUser)}, 'LAB_ORDER', ${sqlStr(IDS.labOrderCompleted)}, 'INTERNAL_WALLET', 'INT-001', 200000.00, 'SUCCEEDED', now() - interval '4 days', now() - interval '5 days', 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO pay_escrow_holds (id, payment_txn_id, reference_type, reference_id, payer_user_id, payee_user_id, gross_amount_vnd, refunded_amount_vnd, commission_fee_vnd, net_payout_amount_vnd, status, auto_release_at, settled_at, version)
VALUES
(${sqlStr(IDS.escrowMktInspect)}, ${sqlStr(IDS.txnMktInspect)}, 'MARKETPLACE_ORDER', ${sqlStr(IDS.mktOrderInspecting)}, ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.sellerUser)}, 3935000.00, 0.00, 195000.00, 3740000.00, 'HELD', now() + interval '56 hours', NULL, 0),
(${sqlStr(IDS.escrowMktComplete)}, ${sqlStr(IDS.txnMktComplete)}, 'MARKETPLACE_ORDER', ${sqlStr(IDS.mktOrderCompleted)}, ${sqlStr(IDS.customerUser)}, ${sqlStr(IDS.sellerUser)}, 1885000.00, 0.00, 92500.00, 1792500.00, 'RELEASED_TO_PAYEE', now() - interval '8 days', now() - interval '9 days', 0)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, auto_release_at = EXCLUDED.auto_release_at;

DELETE FROM pay_wallet_ledger_entries WHERE wallet_id = ${sqlStr(IDS.walletCustomer)};
INSERT INTO pay_wallet_ledger_entries (id, journal_group_id, wallet_id, payment_txn_id, entry_direction, entry_type, amount_vnd, balance_after_vnd, reference_type, reference_id, created_at)
VALUES
(gen_random_uuid(), 'a8000001-0000-4000-8000-000000000001', ${sqlStr(IDS.walletCustomer)}, ${sqlStr(IDS.txnLabComplete)}, 'CREDIT', 'BLANK_ROLL_REFUND', 45000.00, 7435000.00, 'LAB_ORDER', ${sqlStr(IDS.labOrderCompleted)}, now() - interval '4 days'),
(gen_random_uuid(), 'a8000001-0000-4000-8000-000000000002', ${sqlStr(IDS.walletCustomer)}, ${sqlStr(IDS.txnMktInspect)}, 'DEBIT', 'ESCROW_IN', 3935000.00, 3500000.00, 'MARKETPLACE_ORDER', ${sqlStr(IDS.mktOrderInspecting)}, now() - interval '16 hours'),
(gen_random_uuid(), 'a8000001-0000-4000-8000-000000000003', ${sqlStr(IDS.walletCustomer)}, NULL, 'CREDIT', 'ESCROW_RELEASE', 1500000.00, 3500000.00, 'MARKETPLACE_ORDER', ${sqlStr(IDS.mktOrderCompleted)}, now() - interval '2 hours');`);

  // 8. Messaging Conversations & Messages
  sqlLines.push(`
INSERT INTO msg_conversations (id, context_type, context_reference_id, last_message_at, version)
VALUES
(${sqlStr(IDS.convMarket)}, 'MARKET_LISTING', ${sqlStr(IDS.mktPentaxK1000Customer)}, now() - interval '25 minutes', 0),
(${sqlStr(IDS.convLab)}, 'LAB_ORDER', ${sqlStr(IDS.labOrderProcessing)}, now() - interval '2 hours', 0)
ON CONFLICT (id) DO UPDATE SET last_message_at = EXCLUDED.last_message_at;

INSERT INTO msg_participants (id, conversation_id, user_id, last_read_at, unread_count)
VALUES
(gen_random_uuid(), ${sqlStr(IDS.convMarket)}, ${sqlStr(IDS.customerUser)}, now() - interval '3 hours', 2),
(gen_random_uuid(), ${sqlStr(IDS.convMarket)}, ${sqlStr(IDS.sellerUser)}, now() - interval '20 minutes', 0),
(gen_random_uuid(), ${sqlStr(IDS.convLab)}, ${sqlStr(IDS.customerUser)}, now() - interval '1 hour', 0),
(gen_random_uuid(), ${sqlStr(IDS.convLab)}, ${sqlStr(IDS.labOwnerUser)}, now() - interval '2 hours', 0)
ON CONFLICT (conversation_id, user_id) DO NOTHING;

DELETE FROM msg_messages WHERE conversation_id IN (${sqlStr(IDS.convMarket)}, ${sqlStr(IDS.convLab)});
INSERT INTO msg_messages (id, conversation_id, sender_user_id, message_type, content, metadata_payload, created_at)
VALUES
('f9000001-0000-4000-8000-000000000001', ${sqlStr(IDS.convMarket)}, ${sqlStr(IDS.sellerUser)}, 'TEXT', 'Chào Gia Huy, mình thấy chiếc Pentax K1000 SE của bạn còn mới quá. Bạn có nhận thương lượng nhẹ qua giao dịch 72h không ạ?', ${sqlJson({ contextTitleSnapshot: "Pentax K1000 SE kèm SMC Pentax-M 50mm f/1.7" })}, now() - interval '2 hours'),
('f9000001-0000-4000-8000-000000000002', ${sqlStr(IDS.convMarket)}, ${sqlStr(IDS.sellerUser)}, 'OFFER_CARD', 'Mình gửi đề nghị mua thiện chí cho chiếc Pentax K1000 SE nhé.', ${sqlJson({ offerId: IDS.offerToCustomerListing, listingId: IDS.mktPentaxK1000Customer, offerType: "PRICE", offeredPriceVnd: 3900000, offerStatus: "PENDING" })}, now() - interval '25 minutes'),
('f9000001-0000-4000-8000-000000000003', ${sqlStr(IDS.convLab)}, ${sqlStr(IDS.customerUser)}, 'TEXT', 'Chào tiệm, cuộn Kodak Vision3 250D hôm qua mình đánh dấu Push +1 stop, nhờ kỹ thuật viên lưu ý giúp mình nha.', ${sqlJson({ contextTitleSnapshot: "Đơn LAB-20261127-012 — Buồng Tối Sài Gòn" })}, now() - interval '4 hours'),
('f9000001-0000-4000-8000-000000000004', ${sqlStr(IDS.convLab)}, ${sqlStr(IDS.labOwnerUser)}, 'TEXT', 'Dạ tiệm đã ghi chú Push +1 trên tem cuộn phim AH-ROLL-2026-003 rồi ạ, đang tiến hành tẩy remjet và tráng ECN-2 trong chiều nay!', '{}'::jsonb, now() - interval '2 hours');`);

  // 9. Community: Expert Articles, Discussions, Comments, Reactions, Workshops
  sqlLines.push(`
INSERT INTO com_expert_articles (id, author_expert_id, slug, title, content_markdown, category, status, approved_for_rag, deleted_at, created_at, version)
VALUES
(${sqlStr(IDS.art1)}, ${sqlStr(IDS.expertUser)}, 'bi-quyet-do-sang-vung-toi-cho-kodak-portra-400', 'Bí quyết đo sáng vùng tối khi chụp Kodak Portra 400', E'## Tại sao Portra 400 thích dư sáng nhẹ?\n\nPhim âm bản màu **Kodak Portra 400** có biên độ ghi nhận vùng sáng (highlight latitude) rất rộng, lên đến hơn 4–5 stop trên mức chuẩn, nhưng nếu thiếu sáng quá 2 stop vùng tối sẽ dễ bị bệt xanh và nổi hạt thô.\n\n### 3 nguyên tắc vàng ngoài hiện trường\n\n1. **Đo sáng vào vùng da hoặc bóng râm**: Nếu chụp chân dung ngược nắng, hãy đặt máy chế độ đo sáng điểm hoặc tiến sát đo trực tiếp vào phần bóng mặt.\n2. **Cân nhắc set ISO ở 200 hoặc 320**: Đánh lừa máy ảnh dư sáng +2/3 stop sẽ cho tông da hồng hào và mịn màng khi scan trên máy Noritsu HS-1800.\n3. **Không cần đẩy Push khi tráng C-41 bình thường**: Cứ báo phòng lab tráng chuẩn C-41 như bình thường để giữ đúng tương phản dịu mắt.', 'FILM_REVIEW', 'PUBLISHED', true, NULL, now() - interval '3 days', 0),
(${sqlStr(IDS.art2)}, ${sqlStr(IDS.expertUser)}, 'push-va-pull-phim-trong-buong-toi-khi-nao-nen-dung', 'Kỹ thuật Push & Pull phim trong buồng tối: Khi nào nên áp dụng?', E'## Hiểu đúng về Push và Pull\n\n**Push phim** là việc bạn chụp cuộn phim ở mức ISO cao hơn định mức (ví dụ chụp Ilford HP5 400 ở ISO 1600) rồi yêu cầu phòng lab **kéo dài thời gian ngâm thuốc tráng hiện**. Kết quả là ảnh cứu được tốc độ màn trập trong bóng tối nhưng hạt nổi rõ và độ tương phản gắt hơn.\n\n### Lưu ý khi gửi Lab\n\n- Luôn ghi rõ **Push +1** hoặc **+2 stop** ngay khi tạo đơn đặt lịch trên AnalogHub để kỹ thuật viên tách mẻ tráng thủ công.\n- Không trộn lẫn hai mức ISO trong cùng một cuộn phim nếu bạn muốn kết quả đồng đều từ đầu tới cuối cuộn.', 'DARKROOM_TECHNIQUE', 'PUBLISHED', true, NULL, now() - interval '6 days', 0),
(${sqlStr(IDS.art3)}, ${sqlStr(IDS.expertUser)}, 'checklist-5-buoc-kiem-tra-may-anh-phim-co-truoc-khi-mua', 'Checklist 5 bước kiểm tra máy ảnh phim cơ trước khi chốt giao dịch', E'## Tận dụng tốt 72 giờ kiểm tra máy\n\nKhi mua máy ảnh phim qua Chợ C2C AnalogHub, tiền thanh toán được giữ bảo vệ trong **72 giờ** kể từ lúc nhận hàng. Hãy kiểm tra tuần tự 5 hạng mục sau:\n\n1. **Nghe tiếng cơ tốc chậm (1s, 1/2s, 1/4s)**: Các tốc chậm thường dễ bị kẹt dầu mỡ nhất.\n2. **Soi mút chắn sáng & bọt xốp gương lật**: Kiểm tra khe nắp lưng xem mút có bị mủn dính tay hay không.\n3. **Thử kim đo sáng ở 2 vùng sáng - tối**: Đảm bảo cảm biến CdS/Silicon phản hồi nhạy.\n4. **Rọi đèn pin qua ống kính**: Phân biệt bụi nhẹ thông thường với rễ tre hoặc mù kính.\n5. **Chụp thử ngay 1 cuộn phim giá mềm (Kodak Gold / Fuji C200)** và gửi tráng lấy nhanh.', 'CAMERA_REPAIR', 'PUBLISHED', true, NULL, now() - interval '9 days', 0),
(${sqlStr(IDS.art4)}, ${sqlStr(IDS.expertUser)}, 'huong-dan-chon-cuon-phim-dau-tien-cho-nguoi-moi', 'Cẩm nang chọn cuộn phim đầu tiên cho người mới làm quen máy cơ', E'## Nên bắt đầu từ dòng phim nào?\n\nNếu bạn mới cầm trên tay chiếc máy SLR đầu tiên như Pentax K1000 hay Nikon FM2n, hãy chọn các dòng phim cân bằng tốt giữa chi phí và độ ổn định màu sắc:\n\n- **Ban ngày trời nắng**: Kodak Gold 200 hoặc Fujicolor C200 cho màu ấm áp dễ nhìn.\n- **Chụp trong nhà, trời râm**: Kodak UltraMax 400 hoặc Portra 400 để không bị rung tay do thiếu tốc.\n- **Tập làm quen bố cục ánh sáng**: Ilford HP5 Plus 400 (Đen trắng) giúp bạn tập trung vào hình khối và độ tương phản.', 'BEGINNER_GUIDE', 'PUBLISHED', true, NULL, now() - interval '12 days', 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  content_markdown = EXCLUDED.content_markdown,
  category = EXCLUDED.category,
  status = 'PUBLISHED',
  approved_for_rag = true;

INSERT INTO com_discussion_posts (id, author_user_id, post_type, title, body_markdown, attached_archive_frame_id, accepted_answer_comment_id, moderation_status, deleted_at, created_at, version)
VALUES
(${sqlStr(IDS.disc1)}, ${sqlStr(IDS.customerUser)}, 'QUESTION_QA', 'Cuộn Portra 400 của mình bị vệt sáng cam dọc cạnh trái khung hình là do đâu?', 'Mình vừa nhận ảnh cuộn Đà Lạt từ Lab, tấm #03 bị một vệt sáng cam chạy dọc cạnh trái dù các tấm khác bình thường. Mọi người cho mình hỏi đây là do hở mút chắn sáng nắp lưng hay lỗi lúc vào phim ạ?', NULL, NULL, 'APPROVED', NULL, now() - interval '1 day', 0),
(${sqlStr(IDS.disc2)}, ${sqlStr(IDS.sellerUser)}, 'QUESTION_QA', 'Có nên mua ống kính bị vài đốm rễ tre rìa kính để chụp phong cảnh không?', 'Mình đang ngắm một chiếc 35mm f/2 có vài sợi rễ tre nhỏ ở mép ngoài thấu kính trước. Không biết khi khép khẩu f/8 thì có ảnh hưởng rõ lên ảnh phim không?', NULL, ${sqlStr(IDS.cmt1)}, 'APPROVED', NULL, now() - interval '4 days', 0),
(${sqlStr(IDS.disc3)}, ${sqlStr(IDS.customerUser)}, 'PHOTO_SHOWCASE', 'Góc Đà Lạt sương sớm qua ống kính Nikkor 50mm f/1.4 & Portra 400', 'Sáng sớm 6h ở hồ Tuyền Lâm sương dày đặc, mình đo sáng vào tán cây và chụp ở tốc 1/250s f/2.8. Cảm ơn Nắng Film Lab đã giữ tông màu dịu mắt rất ưng ý!', ${sqlStr(frameUuid(1, 1))}, NULL, 'APPROVED', NULL, now() - interval '2 days', 0),
(${sqlStr(IDS.disc4)}, ${sqlStr(IDS.expertUser)}, 'DISCUSSION', 'Chia sẻ máy scan yêu thích của bạn: Noritsu HS-1800 hay Frontier SP-3000?', 'Cùng một cuộn Fujicolor C200 nhưng ra file ở hai dòng máy scan lại mang hai cá tính rất khác nhau. Cá nhân mình thích Noritsu cho chân dung còn Frontier cho ảnh đời thường nắng gắt.', NULL, NULL, 'APPROVED', NULL, now() - interval '5 days', 0)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  body_markdown = EXCLUDED.body_markdown,
  accepted_answer_comment_id = EXCLUDED.accepted_answer_comment_id,
  moderation_status = 'APPROVED';

INSERT INTO com_comments (id, target_type, target_id, parent_comment_id, author_user_id, content, created_at, version)
VALUES
(${sqlStr(IDS.cmt1)}, 'DISCUSSION_POST', ${sqlStr(IDS.disc2)}, NULL, ${sqlStr(IDS.expertUser)}, 'Nếu rễ tre chỉ nằm sát rìa ngoài và chưa ăn vào lớp tráng phủ trung tâm thì hầu như không hiện trên khung 35mm, tuy nhiên bạn vẫn nên mang đi lau vệ sinh sớm để tránh lan rộng vào trong mùa ẩm.', now() - interval '3 days', 0),
(${sqlStr(IDS.cmt2)}, 'DISCUSSION_POST', ${sqlStr(IDS.disc1)}, NULL, ${sqlStr(IDS.expertUser)}, 'Vệt sáng màu cam/đỏ thường đến từ phần nắp lưng sau màn trập (phía sau phim), nhiều khả năng mút xốp bản lề nắp lưng Nikon FM2n đã hơi xẹp nhẹ khi chụp ngoài nắng gắt.', now() - interval '18 hours', 0),
(${sqlStr(IDS.cmt3)}, 'DISCUSSION_POST', ${sqlStr(IDS.disc1)}, NULL, ${sqlStr(IDS.labOwnerUser)}, 'Bên mình kiểm tra lại cuộn âm bản gốc thì vệt sáng nằm lan ra cả phần viền lỗ kéo phim, đúng là ánh sáng lọt từ khe bản lề lưng máy bạn nhé. Bạn thay mút khoảng 150k là hết hẳn.', now() - interval '10 hours', 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO com_workshops (id, organizer_user_id, workshop_type, title, description, location_address, start_time, end_time, max_participants, current_participants, ticket_price_vnd, status, created_at, version)
VALUES
(${sqlStr(IDS.ws1)}, ${sqlStr(IDS.expertUser)}, 'PHOTOWALK', 'Photowalk Chợ Lớn sáng Chủ Nhật — Săn nắng xiên & Kiến trúc cổ', 'Hẹn các bạn yêu nhiếp ảnh phim cùng tản bộ khu vực Chợ Bình Tây, chia sẻ mẹo đo sáng ngược nắng và giao lưu máy ảnh giữa buổi.', 'Cà phê Xóm Chợ, 88 Hải Thượng Lãn Ông, Quận 5, TP. Hồ Chí Minh', now() + interval '4 days', now() + interval '4 days 3 hours', 25, 14, 0, 'OPEN', now() - interval '3 days', 0),
(${sqlStr(IDS.ws2)}, ${sqlStr(IDS.labOwnerUser)}, 'WORKSHOP', 'Workshop Tự tráng phim Đen Trắng thủ công từ A đến Z', 'Thực hành pha hóa chất D-76, cách nạp phim vào reel trong túi tối không làm xước phim và tự tay tráng xong 1 cuộn Ilford HP5 Plus mang về.', 'Buồng Tối Sài Gòn — 184/12 Lê Văn Sỹ, Quận 3, TP. Hồ Chí Minh', now() + interval '7 days', now() + interval '7 days 3 hours', 12, 7, 250000, 'OPEN', now() - interval '2 days', 0),
(${sqlStr(IDS.ws3)}, ${sqlStr(IDS.expertUser)}, 'PHOTOWALK', 'Hà Nội Phố Cổ Golden Hour Photowalk', 'Dạo quanh cầu Long Biên và phố Hàng Bông vào khung giờ vàng 16h30–18h30. Phù hợp cho cả người mới chơi phim lẫn các bạn muốn thử ống kính MF.', '18 Hàng Bông, Quận Hoàn Kiếm, Hà Nội', now() + interval '10 days', now() + interval '10 days 2 hours', 30, 11, 0, 'OPEN', now() - interval '1 day', 0)
ON CONFLICT (id) DO UPDATE SET
  start_time = EXCLUDED.start_time,
  end_time = EXCLUDED.end_time,
  status = 'OPEN';`);

  // 10. Notifications for khachhang@analoghub.vn
  sqlLines.push(`
DELETE FROM ntf_notifications WHERE recipient_user_id = ${sqlStr(IDS.customerUser)};
INSERT INTO ntf_notifications (id, recipient_user_id, notification_type, title, body, action_payload, is_read, created_at)
VALUES
(gen_random_uuid(), ${sqlStr(IDS.customerUser)}, 'LAB_ROLL_DEVELOPING', 'Cuộn phim AH-ROLL-2026-003 đang được tráng', 'Buồng Tối Sài Gòn đã đưa cuộn Kodak Vision3 250D (Push +1) vào quy trình tráng ECN-2.', '{"orderId": "${IDS.labOrderProcessing}"}'::jsonb, false, now() - interval '3 hours'),
(gen_random_uuid(), ${sqlStr(IDS.customerUser)}, 'NEW_OFFER_RECEIVED', 'Có đề nghị trả giá mới cho Pentax K1000 SE', 'Trần Minh Quân đã gửi đề nghị giá 3.900.000 ₫ trong hộp thư thương lượng.', '{"conversationId": "${IDS.convMarket}", "offerId": "${IDS.offerToCustomerListing}"}'::jsonb, false, now() - interval '25 minutes'),
(gen_random_uuid(), ${sqlStr(IDS.customerUser)}, 'ARCHIVE_ROLL_READY', 'Ảnh scan Đà Lạt đã sẵn sàng trong Kho số', '6 khung hình từ cuộn Kodak Portra 400 đã được Nắng Film Lab trả về Kho ảnh số.', '{"rollId": "${IDS.arcRoll1}"}'::jsonb, true, now() - interval '3 days');`);

  const roleIdByCode = queryPostgresMap("SELECT code, id FROM iam_roles;");
  const existingStockIdByCode = queryPostgresMap("SELECT code, id FROM lab_film_stock_catalog;");
  existingStockIdByCode.KODAK_PORTRA_160_120 ??= IDS.stockPortra160_120;
  existingStockIdByCode.ILFORD_DELTA_3200 ??= IDS.stockDelta3200;
  existingStockIdByCode.FUJI_PROVIA_100F ??= IDS.stockProvia100f;
  existingStockIdByCode.KODAK_EKTAR_100 ??= IDS.stockEktar100;

  const bulkResult = generateBulkSqlAndSearchDocs({
    demoIds: IDS,
    demoLabs: labsData,
    demoListings: listingsData,
    bcryptHash: BCRYPT_ANALOG_123,
    roleIdByCode,
    existingStockIdByCode,
    poolAssets,
    storagePublicBaseUrl: STORAGE_PUBLIC_BASE_URL,
  });

  sqlLines.push("");
  sqlLines.push("-- =========================================================================");
  sqlLines.push("-- BULK SEED DATA (100-1,000 ROWS PER TABLE)");
  sqlLines.push("-- =========================================================================");
  sqlLines.push(...bulkResult.sqlChunks);
  sqlLines.push("COMMIT;");

  fs.writeFileSync(BULK_SQL_PATH, sqlLines.join("\n"), "utf8");

  const sqlBuffer = fs.readFileSync(BULK_SQL_PATH);
  const psqlResult = spawnSync(
    "docker",
    [
      "exec",
      "-i",
      PG_CONTAINER,
      "psql",
      "-U",
      PG_USER,
      "-d",
      PG_DB,
      "-q",
      "-v",
      "ON_ERROR_STOP=1",
    ],
    {
      input: sqlBuffer,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    }
  );
  if (psqlResult.status !== 0) {
    console.error(psqlResult.stdout);
    console.error(psqlResult.stderr);
    throw new Error(`psql execution failed with exit code ${psqlResult.status}`);
  }
  console.log("PostgreSQL seeded successfully (demo + bulk).");

  console.log("4/4 Indexing Labs & Listings into Elasticsearch (" + ES_BASE_URL + ")...");

  // Ensure ES indices exist with repo mappings
  const labMapping = fs.readFileSync(
    path.join(ROOT_DIR, "backend", "src", "main", "resources", "elasticsearch", "lab-index-mapping.json"),
    "utf8"
  );
  const listingMapping = fs.readFileSync(
    path.join(ROOT_DIR, "backend", "src", "main", "resources", "elasticsearch", "listing-index-mapping.json"),
    "utf8"
  );

  for (const [indexName, mappingBody] of [
    ["analoghub_labs_v1", labMapping],
    ["analoghub_listings_v1", listingMapping],
  ]) {
    const headRes = await fetch(`${ES_BASE_URL}/${indexName}`, { method: "HEAD" });
    if (headRes.status === 404) {
      const createRes = await fetch(`${ES_BASE_URL}/${indexName}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: mappingBody,
      });
      if (!createRes.ok) {
        throw new Error(`Failed creating index ${indexName}: ${await createRes.text()}`);
      }
    }
  }

  // Bulk index Labs (demo + bulk) in chunks of 200
  const nowIso = new Date().toISOString();
  const labEsPairs = [];
  for (const lab of labsData) {
    labEsPairs.push({
      action: { index: { _index: "analoghub_labs_v1", _id: lab.id } },
      doc: {
        labId: lab.id,
        slug: lab.slug,
        name: lab.name,
        bio: lab.bio,
        fullAddress: lab.fullAddress,
        districtCode: lab.districtCode,
        provinceCode: lab.provinceCode,
        location: { lat: lab.lat, lon: lab.lon },
        coverImageUrl: lab.coverUrl,
        status: "ACTIVE",
        supportedFormats: lab.formats,
        supportedProcesses: lab.processes,
        scannerModels: lab.scanners,
        minPriceVnd: lab.minPrice,
        maxPriceVnd: lab.maxPrice,
        estimatedTurnaroundHours: lab.turnaround,
        isAcceptingOrders: true,
        avgRating: lab.rating,
        reviewCount: lab.reviews,
        updatedAt: nowIso,
      },
    });
  }
  for (const labDoc of bulkResult.extraLabsForEs) {
    labEsPairs.push({
      action: { index: { _index: "analoghub_labs_v1", _id: labDoc.labId } },
      doc: { ...labDoc, updatedAt: nowIso },
    });
  }
  await postEsBulkInChunks(labEsPairs, 200);

  // Bulk index Marketplace Listings (demo + bulk) in chunks of 200
  const mktEsPairs = [];
  for (let i = 0; i < listingsData.length; i++) {
    const m = listingsData[i];
    const thumb = (mktUploadedById[m.id] || [])[0]?.url || null;
    const createdIso = new Date(Date.now() - i * 3600 * 1000).toISOString();
    mktEsPairs.push({
      action: { index: { _index: "analoghub_listings_v1", _id: m.id } },
      doc: {
        listingId: m.id,
        sellerUserId: m.sellerId,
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
        thumbnailUrl: thumb,
        provinceCode: m.provinceCode,
        districtCode: m.districtCode,
        status: "PUBLISHED",
        createdAt: createdIso,
      },
    });
  }
  for (const mDoc of bulkResult.extraListingsForEs) {
    mktEsPairs.push({
      action: { index: { _index: "analoghub_listings_v1", _id: mDoc.listingId } },
      doc: mDoc,
    });
  }
  await postEsBulkInChunks(mktEsPairs, 200);

  await fetch(`${ES_BASE_URL}/analoghub_labs_v1,analoghub_listings_v1/_refresh`, {
    method: "POST",
  });

  console.log("✅ All PostgreSQL, MinIO, and Elasticsearch seed data loaded cleanly!");
  console.log(`   - MinIO images uploaded: 52 demo + ${poolTasks.length} pool = ${52 + poolTasks.length}`);
  console.log(`   - Elasticsearch indexed: ${labEsPairs.length} labs, ${mktEsPairs.length} listings`);
  console.log("   - Summary target counts:", JSON.stringify(bulkResult.summaryCounts));
}

main().catch((err) => {
  console.error("❌ Seeding failed:", err);
  process.exit(1);
});
