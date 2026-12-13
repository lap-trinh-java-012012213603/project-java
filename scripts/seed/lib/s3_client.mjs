import crypto from "node:crypto";
import fs from "node:fs";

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

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export class MinioS3Client {
  constructor({ endpoint, bucket, region, accessKey, secretKey, publicBaseUrl }) {
    this.endpoint = endpoint.replace(/\/+$/, "");
    this.bucket = bucket;
    this.region = region;
    this.accessKey = accessKey;
    this.secretKey = secretKey;
    this.publicBaseUrl = publicBaseUrl.replace(/\/+$/, "");
  }

  async request({ method, objectPath, query = "", body = Buffer.alloc(0), contentType, allow404 = false }) {
    const urlObj = new URL(this.endpoint);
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

    const sortedKeys = Object.keys(headersToSign).sort();
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersToSign[k].trim()}\n`).join("");
    const signedHeaders = sortedKeys.join(";");

    const canonicalRequest = [
      method,
      canonicalUri,
      query,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(Buffer.from(canonicalRequest, "utf8")),
    ].join("\n");

    const kDate = hmacSha256(`AWS4${this.secretKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, this.region);
    const kService = hmacSha256(kRegion, "s3");
    const kSigning = hmacSha256(kService, "aws4_request");
    const signature = hmacSha256(kSigning, stringToSign, "hex");

    const authorization = `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const fullUrl = `${this.endpoint}${canonicalUri}${query ? `?${query}` : ""}`;

    const res = await fetch(fullUrl, {
      method,
      headers: {
        ...headersToSign,
        Authorization: authorization,
      },
      body: method === "GET" || method === "HEAD" ? undefined : payloadBuf,
    });

    if (allow404 && (res.status === 404 || res.status === 403)) {
      return res;
    }
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`S3 ${method} ${fullUrl} failed (${res.status}): ${text}`);
    }
    return res;
  }

  async ensureBucketAndPublicPolicy() {
    const head = await this.request({
      method: "HEAD",
      objectPath: `/${this.bucket}`,
      allow404: true,
    });
    if (head.status === 404) {
      await this.request({ method: "PUT", objectPath: `/${this.bucket}` });
    }

    const policy = JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Sid: "AllowPublicReadForPublicPrefix",
          Effect: "Allow",
          Principal: { AWS: ["*"] },
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${this.bucket}/public/*`],
        },
      ],
    });

    await this.request({
      method: "PUT",
      objectPath: `/${this.bucket}`,
      query: "policy=",
      body: policy,
      contentType: "application/json",
    });
  }

  async headObject(objectKey) {
    const res = await this.request({
      method: "HEAD",
      objectPath: `/${this.bucket}/${objectKey}`,
      allow404: true,
    });
    if (!res.ok) {
      return { exists: false, contentLength: 0, etag: null };
    }
    return {
      exists: true,
      contentLength: Number(res.headers.get("content-length") || 0),
      etag: res.headers.get("etag"),
    };
  }

  async putObject(objectKey, buffer, contentType = "image/jpeg") {
    await this.request({
      method: "PUT",
      objectPath: `/${this.bucket}/${objectKey}`,
      body: buffer,
      contentType,
    });
  }

  async deleteObject(objectKey) {
    await this.request({
      method: "DELETE",
      objectPath: `/${this.bucket}/${objectKey}`,
      allow404: true,
    });
  }

  async listAllObjectKeys(prefix = "") {
    const keys = [];
    let continuationToken = "";
    while (true) {
      const params = [
        "list-type=2",
        "max-keys=1000",
        prefix ? `prefix=${encodeURIComponent(prefix)}` : "",
        continuationToken ? `continuation-token=${encodeURIComponent(continuationToken)}` : "",
      ]
        .filter(Boolean)
        .sort()
        .join("&");

      const res = await this.request({
        method: "GET",
        objectPath: `/${this.bucket}`,
        query: params,
      });
      const xml = await res.text();
      for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) {
        keys.push(decodeXmlEntities(m[1]));
      }
      const truncated = /<IsTruncated>true<\/IsTruncated>/i.test(xml);
      const tokenMatch = xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/);
      if (!truncated || !tokenMatch) {
        break;
      }
      continuationToken = decodeXmlEntities(tokenMatch[1]);
    }
    return keys;
  }

  async wipeBucket() {
    const keys = await this.listAllObjectKeys();
    for (let i = 0; i < keys.length; i += 20) {
      await Promise.all(keys.slice(i, i + 20).map((k) => this.deleteObject(k)));
    }
    return keys.length;
  }

  /**
   * Preserves existing MinIO object at objectKey unless forceUpload=true.
   */
  async uploadIfNeeded(localFilePath, objectKey, { forceUpload = false } = {}) {
    const buf = fs.readFileSync(localFilePath);
    const localSha256 = sha256Hex(buf);

    if (!forceUpload) {
      const head = await this.headObject(objectKey);
      if (head.exists) {
        return {
          key: objectKey,
          existed: true,
          sizeBytes: head.contentLength || buf.length,
          sha256: localSha256,
          publicUrl: `${this.publicBaseUrl}/${objectKey}`,
        };
      }
    }

    await this.putObject(objectKey, buf, "image/jpeg");
    return {
      key: objectKey,
      existed: false,
      sizeBytes: buf.length,
      sha256: localSha256,
      publicUrl: `${this.publicBaseUrl}/${objectKey}`,
    };
  }
}
