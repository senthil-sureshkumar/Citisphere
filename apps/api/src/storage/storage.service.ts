import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { isProductionLike } from '../runtime-environment';

@Injectable()
export class StorageService {
  private readonly driver = (process.env.STORAGE_DRIVER ?? 'local').toLowerCase();
  private readonly bucket = process.env.S3_BUCKET ?? '';
  private readonly s3 =
    this.driver === 's3'
      ? new S3Client({
          region: process.env.S3_REGION ?? 'auto',
          endpoint: process.env.S3_ENDPOINT || undefined,
          forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
          credentials:
            process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
              ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
              : undefined,
        })
      : null;

  constructor() {
    if (isProductionLike() && this.driver !== 's3')
      throw new Error('Production document storage requires STORAGE_DRIVER=s3');
    if (this.driver === 's3' && !this.bucket) throw new Error('S3_BUCKET is required when STORAGE_DRIVER=s3');
  }

  private root() {
    return resolve(process.env.STORAGE_ROOT || join(process.cwd(), '.citisphere-storage'));
  }
  private path(key: string) {
    const target = resolve(this.root(), key);
    if (!target.startsWith(`${this.root()}${sep}`)) throw new BadRequestException('Invalid document storage key');
    return target;
  }

  async save(organizationId: string, employeeId: string, contentBase64: string, contentType: string) {
    const content = Buffer.from(contentBase64, 'base64');
    if (!content.length || content.length > 25_000_000)
      throw new BadRequestException('Document must contain between 1 byte and 25 MB');
    const signatures: Record<string, (buffer: Buffer) => boolean> = {
      'application/pdf': (buffer) => buffer.subarray(0, 5).toString() === '%PDF-',
      'image/png': (buffer) =>
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      'image/jpeg': (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': (buffer) =>
        buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b,
      'application/msword': (buffer) =>
        buffer.length >= 8 &&
        buffer.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])),
      'text/plain': (buffer) => !buffer.includes(0),
    };
    const signature = signatures[contentType.toLowerCase()];
    if (!signature || !signature(content))
      throw new BadRequestException('Document content does not match its allowed file type');
    const key = `${organizationId}/${employeeId}/${randomUUID()}`;
    if (this.s3)
      await this.s3.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: content,
          ContentType: contentType,
          ServerSideEncryption:
            process.env.S3_SERVER_SIDE_ENCRYPTION?.toLowerCase() === 'none'
              ? undefined
              : process.env.S3_SERVER_SIDE_ENCRYPTION === 'aws:kms'
                ? 'aws:kms'
                : 'AES256',
          SSEKMSKeyId:
            process.env.S3_SERVER_SIDE_ENCRYPTION === 'aws:kms' ? process.env.S3_KMS_KEY_ID || undefined : undefined,
        }),
      );
    else {
      const target = this.path(key);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content, { flag: 'wx' });
    }
    return { key, sizeBytes: content.length };
  }

  async read(key: string) {
    try {
      if (!this.s3) return await readFile(this.path(key));
      const result = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      if (!result.Body) throw new Error('Missing object body');
      return Buffer.from(await result.Body.transformToByteArray());
    } catch {
      throw new NotFoundException('Document file is unavailable');
    }
  }

  async downloadUrl(key: string) {
    if (!this.s3) return null;
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: 300 });
  }

  async remove(key: string) {
    if (this.s3) await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
    else await rm(this.path(key), { force: true });
  }
}
