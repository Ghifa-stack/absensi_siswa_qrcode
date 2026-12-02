import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

function getS3Config() {
  return {
    endpoint: process.env.S3_ENDPOINT || "http://localhost:9000",
    region: process.env.S3_REGION || "us-east-1",
    bucket: process.env.S3_BUCKET || "absensi-attachments",
    accessKeyId: process.env.S3_ACCESS_KEY || "minioadmin",
    secretAccessKey: process.env.S3_SECRET_KEY || "minioadmin123",
    forcePathStyle: (process.env.S3_FORCE_PATH_STYLE || "true") === "true",
  };
}

function createS3Client(): { client: S3Client; bucket: string } {
  const cfg = getS3Config();
  const client = new S3Client({
    endpoint: cfg.endpoint,
    region: cfg.region,
    forcePathStyle: cfg.forcePathStyle,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  return { client, bucket: cfg.bucket };
}

async function ensureBucketExists(client: S3Client, bucket: string): Promise<void> {
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  }
}

/** Upload an object buffer to MinIO/S3-compatible storage and return its storage key. */
export async function uploadObjectToS3(
  key: string,
  body: Buffer,
  contentType: string
): Promise<string> {
  const { client, bucket } = createS3Client();
  await ensureBucketExists(client, bucket);

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );

  return key;
}

/** Fetch an object buffer and content type from MinIO/S3-compatible storage. */
export async function getObjectFromS3(
  key: string
): Promise<{ body: Uint8Array; contentType: string } | null> {
  const { client, bucket } = createS3Client();
  try {
    const response = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
      })
    );
    if (!response.Body) {
      return null;
    }
    const bytes = await response.Body.transformToByteArray();
    return {
      body: bytes,
      contentType: response.ContentType || "application/octet-stream",
    };
  } catch {
    return null;
  }
}
