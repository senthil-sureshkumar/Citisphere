import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';

@Injectable()
export class StorageService {
  private root() { return resolve(process.env.STORAGE_ROOT || join(process.cwd(), '.citisphere-storage')); }
  private path(key: string) {
    const target = resolve(this.root(), key);
    if (!target.startsWith(`${this.root()}${sep}`)) throw new BadRequestException('Invalid document storage key');
    return target;
  }
  async save(organizationId: string, employeeId: string, contentBase64: string) {
    const content = Buffer.from(contentBase64, 'base64');
    if (!content.length || content.length > 25_000_000) throw new BadRequestException('Document must contain between 1 byte and 25 MB');
    const key = `${organizationId}/${employeeId}/${randomUUID()}`;
    const target = this.path(key); await mkdir(dirname(target), { recursive: true }); await writeFile(target, content, { flag: 'wx' });
    return { key, sizeBytes: content.length };
  }
  async read(key: string) { try { return await readFile(this.path(key)); } catch { throw new NotFoundException('Document file is unavailable'); } }
  async remove(key: string) { await rm(this.path(key), { force: true }); }
}
