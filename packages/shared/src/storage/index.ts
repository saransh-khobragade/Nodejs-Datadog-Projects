import {
  S3Client,
  PutObjectCommand,
  CreateBucketCommand,
  HeadBucketCommand,
} from '@aws-sdk/client-s3';
import { metrics } from '@app/observability';
import { sharedConfig } from '../config';

let client: S3Client | null = null;

function getClient(): S3Client {
  if (!client) {
    client = new S3Client({
      endpoint: sharedConfig.s3.endpoint,
      region: sharedConfig.s3.region,
      credentials: {
        accessKeyId: sharedConfig.s3.accessKeyId,
        secretAccessKey: sharedConfig.s3.secretAccessKey,
      },
      forcePathStyle: sharedConfig.s3.forcePathStyle,
    });
  }
  return client;
}

export async function ensureBucket(
  bucket = sharedConfig.s3.bucket
): Promise<void> {
  const c = getClient();
  try {
    await c.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    try {
      await c.send(new CreateBucketCommand({ Bucket: bucket }));
    } catch {
      // bucket may have been created concurrently; ignore
    }
  }
}

/** Uploads a JSON object, recording storage.uploads / storage.upload_time. */
export async function putJson(
  key: string,
  body: unknown,
  bucket = sharedConfig.s3.bucket
): Promise<void> {
  const start = Date.now();
  try {
    await getClient().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: JSON.stringify(body),
        ContentType: 'application/json',
      })
    );
    metrics.histogram('STORAGE_UPLOAD_TIME', Date.now() - start, { bucket });
    metrics.increment('STORAGE_UPLOADS', 1, { bucket, status: 'success' });
  } catch (err) {
    metrics.increment('STORAGE_UPLOADS', 1, { bucket, status: 'error' });
    throw err;
  }
}
