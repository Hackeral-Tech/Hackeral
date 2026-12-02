import { GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const endpoint = process.env.B2_ENDPOINT;
const region = process.env.B2_REGION ?? "us-west-004";
const bucket = process.env.B2_BUCKET;
const keyId = process.env.B2_KEY_ID;
const appKey = process.env.B2_APP_KEY;
const publicBase = process.env.B2_PUBLIC_URL;
const privateMode = process.env.B2_PRIVATE === "true" || !publicBase;

export function storageConfigured() {
  return Boolean(endpoint && bucket && keyId && appKey && (publicBase || privateMode));
}

export function isPrivateStorage() {
  return privateMode;
}

function client() {
  return new S3Client({
    region,
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: keyId!, secretAccessKey: appKey! },
  });
}

export function publicUrl(key: string) {
  if (privateMode) return `/api/images/${key}`;
  return `${publicBase!.replace(/\/$/, "")}/${key}`;
}

export async function presignImageUpload(contentType: string, extension: string, prefix = "events") {
  if (!storageConfigured()) throw new Error("storage-not-configured");

  const key = `${prefix}/${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
    CacheControl: "public, max-age=31536000, immutable",
  });

  const uploadUrl = await getSignedUrl(client(), command, { expiresIn: 600 });
  return { uploadUrl, key, publicUrl: publicUrl(key) };
}

export async function presignImageRead(key: string) {
  if (!storageConfigured()) throw new Error("storage-not-configured");
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  return getSignedUrl(client(), command, { expiresIn: 3600 });
}

export async function storageHealthy() {
  if (!storageConfigured()) {
    console.error("B2 config incomplete", {
      endpoint: Boolean(endpoint),
      bucket: Boolean(bucket),
      keyId: Boolean(keyId),
      appKey: Boolean(appKey),
      publicBase: Boolean(publicBase),
      privateMode,
    });
    return false;
  }
  try {
    await client().send(new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 1 }));
    return true;
  } catch (error) {
    console.error("B2 health check failed", {
      name: (error as { name?: string }).name,
      status: (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode,
    });
    return false;
  }
}