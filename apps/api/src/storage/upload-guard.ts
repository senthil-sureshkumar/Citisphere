import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { Transform, type TransformCallback } from 'node:stream';
import { matchesFileType, SIGNATURE_BYTES } from './file-signatures';

/**
 * Sits between an upload request and storage. It passes the bytes through unchanged while checking, as they
 * arrive, that the file is no longer than the length the client declared, that its first bytes match the declared
 * type, and that it was not cut short. The first failure is kept in `failure` so the caller can report it even
 * when a storage client wraps the stream error.
 */
export class UploadGuard extends Transform {
  failure: Error | null = null;
  private received = 0;
  private head = Buffer.alloc(0);
  private held: Buffer[] = [];
  private checked = false;

  constructor(
    private readonly contentType: string,
    private readonly declaredBytes: number,
  ) {
    super();
  }

  private reject(error: Error, callback: TransformCallback) {
    this.failure ??= error;
    callback(this.failure);
  }

  private signatureMatches() {
    this.checked = true;
    return matchesFileType(this.contentType, this.head);
  }

  override _transform(chunk: Buffer, _encoding: BufferEncoding, callback: TransformCallback) {
    this.received += chunk.length;
    if (this.received > this.declaredBytes)
      return this.reject(new BadRequestException('The upload is longer than its declared length'), callback);
    // Text has no signature, so every chunk is checked for binary content instead of just the first.
    if (this.contentType === 'text/plain' && chunk.includes(0))
      return this.reject(new BadRequestException('Document content does not match its allowed file type'), callback);

    if (this.checked) return callback(null, chunk);
    this.held.push(chunk);
    this.head = Buffer.concat([this.head, chunk]).subarray(0, SIGNATURE_BYTES);
    if (this.head.length < SIGNATURE_BYTES) return callback();
    if (!this.signatureMatches())
      return this.reject(new BadRequestException('Document content does not match its allowed file type'), callback);
    callback(null, Buffer.concat(this.held.splice(0)));
  }

  override _flush(callback: TransformCallback) {
    if (this.received === 0) return this.reject(new BadRequestException('The document is empty'), callback);
    if (this.received !== this.declaredBytes)
      return this.reject(new BadRequestException('The upload ended before its declared length'), callback);
    // A file shorter than the signature window is judged on the bytes it has.
    if (!this.checked) {
      if (!this.signatureMatches())
        return this.reject(new BadRequestException('Document content does not match its allowed file type'), callback);
      this.push(Buffer.concat(this.held.splice(0)));
    }
    callback();
  }
}

export const tooLarge = (maxBytes: number) =>
  new PayloadTooLargeException(`Documents must be ${Math.floor(maxBytes / 1_000_000)} MB or smaller`);
