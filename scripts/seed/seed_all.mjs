#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MinioS3Client } from "./lib/s3_client.mjs";
import { buildSqlAndEsDocs, getDemoTenantUploads, loadSeedDatasets } from "./lib/sql_builder.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..", "..");
const ENV_PATH = path.join(ROOT_DIR, ".env");
const DATA_DIR = path.join(__dirname, "data");
const BUILD_DIR = path.join(__dirname, ".build");

function parseArgs(argv) {
  const flags = {
    fresh: false,
    resetMinio: false,
    forceUpload: false,
    skipEs: false,
    embedOllama: false,
    sqlOnly: false,
    help: false,
  };
  for (const a of argv) {
    if (a === "--fresh") flags.fresh = true;
    else if (a === "--reset-minio") flags.resetMinio = true;
    else if (a === "--force-upload") flags.forceUpload = true;
    else if (a === "--skip-es") flags.skipEs = true;
    else if (a === "--embed-ollama") flags.embedOllama = true;
    else if (a === "--sql-only") flags.sqlOnly = true;
    else if (a === "--help" || a === "-h") flags.help = true;
    else {
      throw new Error(`Unknown flag: ${a}. Run with --help for usage.`);
    }
  }
  return flags;
}

function printHelp() {
  console.log(`AnalogHub Real-Data Seeder
Usage: node scripts/seed/seed_all.mjs [options]

Options:
  --fresh         Truncate existing seeded tables & recreate ES indices before seeding
  --reset-minio   Wipe all objects in the target MinIO bucket before uploading
  --force-upload  Re-upload files to MinIO even if objectKey already exists (default keeps existing)
  --skip-es       Skip Elasticsearch indexing
  --embed-ollama  Generate real 768d embeddings via Ollama nomic-embed-text (slower)
  --sql-only      Generate scripts/seed/.build/seed_all.sql & ES NDJSON files offline without Docker
  --help, -h      Show this help message`);
}

function loadEnvFile(envFile) {
  const env = {};
  if (!fs.existsSync(envFile)) return env;
  for (const rawLine of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

async function runWithConcurrency(items, concurrency, workerFn) {
  if (!items.length) return [];
  const results = new Array(items.length);
  let nextIdx = 0;
  const workers = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= items.length) break;
        results[idx] = await workerFn(items[idx], idx);
      }
    })
  );
  return results;
}

function runPsqlQuery(pgContainer, pgUser, pgDb, sql) {
  const res = spawnSync(
    "docker",
    ["exec", "-i", pgContainer, "psql", "-U", pgUser, "-d", pgDb, "-Atc", sql],
    { encoding: "utf8" }
  );
  if (res.status !== 0) {
    throw new Error(`Postgres query failed: ${res.stderr || res.stdout}`);
  }
  return res.stdout.trim();
}

function execSqlBuffer(pgContainer, pgUser, pgDb, sqlBuffer) {
  const res = spawnSync(
    "docker",
    ["exec", "-i", pgContainer, "psql", "-U", pgUser, "-d", pgDb, "-q", "-v", "ON_ERROR_STOP=1"],
    { input: sqlBuffer, encoding: "utf8", maxBuffer: 128 * 1024 * 1024 }
  );
  if (res.status !== 0) {
    throw new Error(`psql execution failed (exit ${res.status}):\n${res.stdout}\n${res.stderr}`);
  }
}

const DEMO_ASSET_MAPPINGS = [
  { objectKey: "public/marketplace/models/nikon-fm2n-1.jpg", destRel: "1-customer-marketplace/nikon-fm2n-front.jpg" },
  { objectKey: "public/marketplace/models/nikon-fm2n-2.jpg", destRel: "1-customer-marketplace/nikon-fm2n-back.jpg" },
  { objectKey: "public/community/seed/comm-001.jpg", destRel: "2-lab-scan-frames/frame-01-analog.jpg" },
  { objectKey: "public/community/seed/comm-002.jpg", destRel: "2-lab-scan-frames/frame-02-analog.jpg" },
  { objectKey: "public/community/seed/comm-003.jpg", destRel: "2-lab-scan-frames/frame-03-analog.jpg" },
  { objectKey: "public/community/seed/comm-004.jpg", destRel: "2-lab-scan-frames/frame-04-analog.jpg" },
  { objectKey: "public/labs/36-lab-coffee-zone5/cover.jpg", destRel: "3-expert-article/darkroom-lab-cover.jpg" },
  { objectKey: "public/community/seed/comm-005.jpg", destRel: "3-expert-article/film-sample-guide.jpg" },
];

function exportDemoAssets(datasets) {
  const byKey = new Map((datasets.manifest.assets || []).map((a) => [a.objectKey, a]));
  const outRoot = path.join(ROOT_DIR, "uploads", "demo-assets");
  let exported = 0;
  for (const item of DEMO_ASSET_MAPPINGS) {
    const asset = byKey.get(item.objectKey);
    if (!asset) {
      throw new Error(`Demo asset key missing in manifest: ${item.objectKey}`);
    }
    const srcAbs = path.join(__dirname, asset.localRelPath);
    const destAbs = path.join(outRoot, item.destRel);
    fs.mkdirSync(path.dirname(destAbs), { recursive: true });
    fs.copyFileSync(srcAbs, destAbs);
    exported++;
  }
  return { outRoot, exported };
}

function flushRedisBestEffort(redisContainer) {
  const res = spawnSync("docker", ["exec", redisContainer, "redis-cli", "FLUSHDB"], {
    encoding: "utf8",
  });
  if (res.status === 0) {
    console.log(`   Redis cache flushed (${redisContainer}).`);
  } else {
    console.warn(`   Warning: Redis FLUSHDB skipped (${res.stderr || res.stdout || "container unavailable"}).`);
  }
}

async function computeOllamaEmbeddings(ollamaUrl, model, built) {
  const out = { knowledge: {}, labs: {}, listings: {} };
  const tasks = [];
  for (const art of built.articles) {
    tasks.push({ group: "knowledge", id: art.id, prompt: `${art.title}\n${art.contentMarkdown.slice(0, 1000)}` });
  }
  for (const l of built.labsMeta) {
    tasks.push({ group: "labs", id: l.uuid, prompt: `${l.name} ${l.fullAddress} ${l.bio}` });
  }
  for (const m of built.listingsMeta) {
    tasks.push({ group: "listings", id: m.id, prompt: `${m.title} ${m.category} ${m.description}` });
  }
  console.log(`Generating ${tasks.length} real 768d embeddings via Ollama (${ollamaUrl}, model=${model})...`);
  let done = 0;
  await runWithConcurrency(tasks, 4, async (t) => {
    const res = await fetch(`${ollamaUrl}/api/embeddings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt: t.prompt }),
    });
    if (!res.ok) {
      throw new Error(`Ollama embedding failed (${res.status}): ${await res.text()}`);
    }
    const data = await res.json();
    if (!Array.isArray(data.embedding) || data.embedding.length !== 768) {
      throw new Error(`Unexpected Ollama embedding dimension for ${t.id}`);
    }
    out[t.group][t.id] = data.embedding;
    done++;
    if (done % 100 === 0 || done === tasks.length) {
      console.log(`  Ollama embeddings: ${done}/${tasks.length}`);
    }
  });
  return out;
}

async function postEsBulkInChunks(esBaseUrl, docPairs, chunkSize = 200) {
  for (let i = 0; i < docPairs.length; i += chunkSize) {
    const slice = docPairs.slice(i, i + chunkSize);
    const lines = [];
    for (const pair of slice) {
      lines.push(JSON.stringify(pair.action));
      lines.push(JSON.stringify(pair.doc));
    }
    const res = await fetch(`${esBaseUrl}/_bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/x-ndjson" },
      body: `${lines.join("\n")}\n`,
    });
    if (!res.ok) {
      throw new Error(`ES bulk HTTP ${res.status}: ${await res.text()}`);
    }
    const json = await res.json();
    if (json.errors) {
      const firstErr = (json.items || []).find((it) => it.index?.error)?.index?.error;
      throw new Error(`ES bulk indexing reported errors: ${JSON.stringify(firstErr)}`);
    }
  }
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  if (flags.help) {
    printHelp();
    return;
  }

  const env = loadEnvFile(ENV_PATH);
  const PG_USER = env.POSTGRES_USER || "analoghub";
  const PG_DB = env.POSTGRES_DB || "analoghub";
  const PG_CONTAINER = env.POSTGRES_CONTAINER_NAME || "analoghub-postgres";
  const REDIS_CONTAINER = env.REDIS_CONTAINER_NAME || "analoghub-redis";
  const ES_BASE_URL = (env.ES_URIS || "http://127.0.0.1:9200").replace("localhost", "127.0.0.1");
  const STORAGE_ENDPOINT = (env.STORAGE_ENDPOINT || "http://127.0.0.1:9000").replace("localhost", "127.0.0.1");
  const STORAGE_PUBLIC_BASE_URL = env.STORAGE_PUBLIC_BASE_URL || "http://localhost:9000/analoghub-media";
  const STORAGE_BUCKET = env.STORAGE_BUCKET_NAME || "analoghub-media";
  const STORAGE_REGION = env.STORAGE_REGION || "ap-southeast-1";
  const S3_ACCESS_KEY = env.STORAGE_ACCESS_KEY || "minioadmin";
  const S3_SECRET_KEY = env.STORAGE_SECRET_KEY || "minioadmin123";
  const OLLAMA_URL = (env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace("localhost", "127.0.0.1");
  const OLLAMA_EMBED_MODEL = env.OLLAMA_EMBEDDING_MODEL || "nomic-embed-text";

  fs.mkdirSync(BUILD_DIR, { recursive: true });
  const datasets = loadSeedDatasets(DATA_DIR);

  if (flags.sqlOnly) {
    console.log("1/2 Building offline SQL + ES NDJSON artifacts in scripts/seed/.build/ ...");
    const built = buildSqlAndEsDocs({
      datasets,
      storagePublicBaseUrl: STORAGE_PUBLIC_BASE_URL,
      fresh: flags.fresh,
    });
    const sqlPath = path.join(BUILD_DIR, "seed_all.sql");
    const esLabsPath = path.join(BUILD_DIR, "es_labs.ndjson");
    const esListingsPath = path.join(BUILD_DIR, "es_listings.ndjson");
    fs.writeFileSync(sqlPath, built.sqlText, "utf8");
    fs.writeFileSync(
      esLabsPath,
      built.labEsPairs.map((p) => `${JSON.stringify(p.action)}\n${JSON.stringify(p.doc)}`).join("\n") + "\n",
      "utf8"
    );
    fs.writeFileSync(
      esListingsPath,
      built.listingEsPairs.map((p) => `${JSON.stringify(p.action)}\n${JSON.stringify(p.doc)}`).join("\n") + "\n",
      "utf8"
    );
    console.log(`2/2 Offline build complete:`);
    console.log(`   - SQL: ${sqlPath} (${(Buffer.byteLength(built.sqlText) / (1024 * 1024)).toFixed(2)} MB)`);
    console.log(`   - ES Labs NDJSON: ${built.labEsPairs.length} docs -> ${esLabsPath}`);
    console.log(`   - ES Listings NDJSON: ${built.listingEsPairs.length} docs -> ${esListingsPath}`);
    console.log("   - Target row counts:", JSON.stringify(built.summaryCounts));
    return;
  }

  // Live mode
  console.log("1/4 Verifying PostgreSQL Flyway schema (" + PG_CONTAINER + ")...");
  const roleCount = Number(runPsqlQuery(PG_CONTAINER, PG_USER, PG_DB, "SELECT COUNT(*) FROM iam_roles;"));
  if (!roleCount || roleCount < 5) {
    throw new Error("Flyway master roles (iam_roles) missing. Start the backend once so Flyway applies V1-V6.");
  }

  console.log(`2/4 Syncing real media assets to MinIO (${STORAGE_ENDPOINT}/${STORAGE_BUCKET})...`);
  const s3 = new MinioS3Client({
    endpoint: STORAGE_ENDPOINT,
    bucket: STORAGE_BUCKET,
    region: STORAGE_REGION,
    accessKey: S3_ACCESS_KEY,
    secretKey: S3_SECRET_KEY,
    publicBaseUrl: STORAGE_PUBLIC_BASE_URL,
  });
  await s3.ensureBucketAndPublicPolicy();
  if (flags.resetMinio) {
    const wiped = await s3.wipeBucket();
    console.log(`   Wiped ${wiped} existing objects from MinIO bucket '${STORAGE_BUCKET}'.`);
  }

  const uploadTargets = [
    ...datasets.manifest.assets.map((a) => ({ localRelPath: a.localRelPath, objectKey: a.objectKey })),
    ...getDemoTenantUploads(datasets),
  ];

  const assetSizeMap = {};
  let uploadedCount = 0;
  let preservedCount = 0;

  await runWithConcurrency(uploadTargets, 16, async (item) => {
    const localAbs = path.join(__dirname, item.localRelPath);
    const res = await s3.uploadIfNeeded(localAbs, item.objectKey, { forceUpload: flags.forceUpload });
    assetSizeMap[item.objectKey] = res.sizeBytes;
    if (res.existed) preservedCount++;
    else uploadedCount++;
  });
  console.log(`   MinIO sync complete: ${uploadedCount} uploaded, ${preservedCount} preserved existing.`);

  console.log("3/4 Generating & executing PostgreSQL seed SQL...");
  let prebuilt = buildSqlAndEsDocs({
    datasets,
    storagePublicBaseUrl: STORAGE_PUBLIC_BASE_URL,
    assetSizeMap,
    fresh: flags.fresh,
  });

  if (flags.embedOllama) {
    const ollamaEmbeddings = await computeOllamaEmbeddings(OLLAMA_URL, OLLAMA_EMBED_MODEL, prebuilt);
    prebuilt = buildSqlAndEsDocs({
      datasets,
      storagePublicBaseUrl: STORAGE_PUBLIC_BASE_URL,
      assetSizeMap,
      ollamaEmbeddings,
      fresh: flags.fresh,
    });
  }

  const sqlPath = path.join(BUILD_DIR, "seed_all.sql");
  fs.writeFileSync(sqlPath, prebuilt.sqlText, "utf8");
  execSqlBuffer(PG_CONTAINER, PG_USER, PG_DB, Buffer.from(prebuilt.sqlText, "utf8"));
  console.log("   PostgreSQL seeded successfully.");
  if (flags.fresh) {
    flushRedisBestEffort(REDIS_CONTAINER);
  }

  if (!flags.skipEs) {
    console.log(`4/4 Indexing Elasticsearch (${ES_BASE_URL})...`);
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
      if (flags.fresh && headRes.status === 200) {
        const delRes = await fetch(`${ES_BASE_URL}/${indexName}`, { method: "DELETE" });
        if (!delRes.ok) throw new Error(`Failed deleting ES index ${indexName}: ${await delRes.text()}`);
      }
      const checkRes = await fetch(`${ES_BASE_URL}/${indexName}`, { method: "HEAD" });
      if (checkRes.status === 404) {
        const createRes = await fetch(`${ES_BASE_URL}/${indexName}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: mappingBody,
        });
        if (!createRes.ok) {
          throw new Error(`Failed creating ES index ${indexName}: ${await createRes.text()}`);
        }
      }
    }

    await postEsBulkInChunks(ES_BASE_URL, prebuilt.labEsPairs, 200);
    await postEsBulkInChunks(ES_BASE_URL, prebuilt.listingEsPairs, 200);
    await fetch(`${ES_BASE_URL}/analoghub_labs_v1,analoghub_listings_v1/_refresh`, { method: "POST" });
    console.log(`   Elasticsearch indexed: ${prebuilt.labEsPairs.length} labs, ${prebuilt.listingEsPairs.length} listings.`);
  } else {
    console.log("4/4 Skipped Elasticsearch (--skip-es).");
  }

  const demoExport = exportDemoAssets(datasets);
  const totalRows = Object.values(prebuilt.summaryCounts).reduce((a, b) => a + b, 0);
  console.log("\n✅ AnalogHub real-world seed completed!");
  console.log(`   - Total rows emitted across ${Object.keys(prebuilt.summaryCounts).length} tables: ${totalRows}`);
  console.log(`   - Demo assets exported (${demoExport.exported} files): ${demoExport.outRoot}`);
  console.log("   - Demo accounts (đã gộp toàn bộ đầu mối demo về 4 role chính):");
  console.log("     * Customer (Google): phangiahuy10072006@gmail.com (Google OAuth2 — Gia Huy Phan)");
  console.log("     * Customer (Backup): khachhang@analoghub.vn (Password: Analog@123 — không cần Google)");
  console.log("     * Lab Owner & Seller: labowner@analoghub.vn (Password: Analog@123 — 8 Lab đầu bảng & 576 tin Chợ máy ảnh)");
  console.log("     * Expert   : chuyengia@analoghub.vn (Password: Analog@123 — toàn bộ Cẩm nang & Workshop)");
  console.log("     * Admin    : admin@analoghub.vn (Password: Analog@123)");
  console.log("     * (Phụ trợ) Shipper: shipper@analoghub.vn | Seller phụ: nguoiban@analoghub.vn (Analog@123)");
  console.log("   - Reset & re-seed anytime: node scripts/seed/seed_all.mjs --fresh");
}

main().catch((err) => {
  console.error("❌ Seeding failed:", err);
  process.exit(1);
});
