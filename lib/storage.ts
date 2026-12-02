import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const endpoint = process.env.B2_ENDPOINT;
const region = process.env.B2_REGION ?? "us-west-004";
const bucket = process.env.B2_BUCKET;
const keyId = process.env.B2_KEY_ID;
const appKey = process.env.B2_APP_KEY;
const publicBase = process.env.B2_PUBLIC_URL;

export function storageConfigured() {
  return Boolean(endpoint && bucket && keyId && appKey && publicBase);
}

export function publicUrl(key: string) {
  if (!publicBase) return "";
  return `${publicBase.replace(/\/$/, "")}/${key}`;
}

export async function presignImageUpload(contentType: string, extension: string) {
  if (!storageConfigured()) throw new Error("storage-not-configured");

  const client = new S3Client({
    region,
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: keyId!, secretAccessKey: appKey! },
  });

  const key = `events/${Date.now()}-${crypto.randomUUID()}.${extension}`;
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
    CacheControl: "public, max-age=31536000, immutable",
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 600 });
  return { uploadUrl, key, publicUrl: publicUrl(key) };
}
