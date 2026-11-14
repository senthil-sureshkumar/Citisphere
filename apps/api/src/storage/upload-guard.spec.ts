import { BadRequestException } from '@nestjs/common';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { UploadGuard } from './upload-guard';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function run(contentType: string, declaredBytes: number, chunks: Buffer[]) {
  const guard = new UploadGuard(contentType, declaredBytes);
  const output: Buffer[] = [];
  await pipeline(Readable.from(chunks), guard, async function* (source) {
    for await (const chunk of source) output.push(chunk as Buffer);
  });
  return Buffer.concat(output);
}

describe('UploadGuard', () => {
  it('passes the bytes through unchanged when the signature is split across chunks', async () => {
    const file = Buffer.concat([PNG_HEADER, Buffer.alloc(20, 1)]);
    const chunks = [file.subarray(0, 3), file.subarray(3, 5), file.subarray(5)];
    expect(await run('image/png', file.length, chunks)).toEqual(file);
  });

  it('judges a file shorter than the signature window on the bytes it has', async () => {
    const tiny = Buffer.from('%PDF-');
    expect(await run('application/pdf', tiny.length, [tiny])).toEqual(tiny);
  });

  it('rejects content that does not match the declared type', async () => {
    const guard = new UploadGuard('application/pdf', 12);
    await expect(pipeline(Readable.from([Buffer.from('not a pdf!!')]), guard)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(guard.failure).toBeInstanceOf(BadRequestException);
  });

  it('rejects a stream longer than it declared', async () => {
    const guard = new UploadGuard('text/plain', 4);
    await expect(pipeline(Readable.from([Buffer.from('12345')]), guard)).rejects.toThrow(/longer than its declared/);
  });

  it('rejects a stream that ends before its declared length, and an empty one', async () => {
    await expect(run('text/plain', 10, [Buffer.from('short')])).rejects.toThrow(/ended before/);
    await expect(run('text/plain', 1, [])).rejects.toThrow(/empty/);
  });

  it('rejects binary bytes anywhere in a plain-text upload, not only at the start', async () => {
    await expect(
      run('text/plain', 12, [Buffer.from('readable'), Buffer.from([0x00, 0x01, 0x02, 0x03])]),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
