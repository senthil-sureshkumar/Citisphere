import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { pipeline, type Readable } from 'node:stream';
import { pipeline as streamPipeline } from 'node:stream/promises';
import { isProductionLike } from '../runtime-environment';
import { matchesFileType, MAX_DOCUMENT_BYTES } from './file-signatures';
import { UploadGuard } from './upload-guard';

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
    if (!content.length || content.length > MAX_DOCUMENT_BYTES)
      throw new BadRequestException('Document must contain between 1 byte and 25 MB');
    if (!matchesFileType(contentType, content))
      throw new BadRequestException('Document content does not match its allowed file type');
    const key = `${organizationId}/${employeeId}/${randomUUID()}`;
    if (this.s3) await this.s3.send(this.putCommand(key, content, contentType));
    else {
      const target = this.path(key);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content, { flag: 'wx' });
    }
    return { key, sizeBytes: content.length };
  }

  private putCommand(key: string, body: Buffer | Readable, contentType: string, contentLength?: number) {
    return new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: body,
      ContentLength: contentLength,
      ContentType: contentType,
      ServerSideEncryption:
        process.env.S3_SERVER_SIDE_ENCRYPTION?.toLowerCase() === 'none'
          ? undefined
          : process.env.S3_SERVER_SIDE_ENCRYPTION === 'aws:kms'
            ? 'aws:kms'
            : 'AES256',
      SSEKMSKeyId:
        process.env.S3_SERVER_SIDE_ENCRYPTION === 'aws:kms' ? process.env.S3_KMS_KEY_ID || undefined : undefined,
    });
  }

  /**
   * Stores an upload as it arrives instead of holding it in memory. `declaredBytes` is the Content-Length the
   * caller already checked against the limit; the guard rejects a stream that is longer, shorter, or does not look
   * like `contentType`. Nothing is visible under the final key until the whole file has been accepted: local files
   * are written to a `.part` file and renamed, and an S3 put that fails stores no object.
   */
  async saveStream(
    organizationId: string,
    employeeId: string,
    source: Readable,
    contentType: string,
    declaredBytes: number,
  ) {
    const key = `${organizationId}/${employeeId}/${randomUUID()}`;
    const guard = new UploadGuard(contentType, declaredBytes);
    try {
      if (this.s3) {
        const body = pipeline(source, guard, () => undefined);
        await this.s3.send(this.putCommand(key, body, contentType, declaredBytes));
      } else {
        const target = this.path(key);
        await mkdir(dirname(target), { recursive: true });
        const partial = `${target}.part`;
        try {
          await streamPipeline(source, guard, createWriteStream(partial, { flags: 'wx' }));
          await rename(partial, target);
        } catch (error) {
          await rm(partial, { force: true });
          throw error;
        }
      }
    } catch (error) {
      if (guard.failure) throw guard.failure;
      // The client went away before sending the whole file. Anything else is a storage fault and stays a 500.
      if ((error as { code?: string }).code === 'ERR_STREAM_PREMATURE_CLOSE' || source.destroyed)
        throw new BadRequestException('The upload was interrupted');
      throw error;
    }
    return { key, sizeBytes: declaredBytes };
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
