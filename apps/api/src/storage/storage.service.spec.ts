import { BadRequestException } from '@nestjs/common';
import { StorageService } from './storage.service';

describe('StorageService document validation', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('rejects content whose signature does not match its declared type', async () => {
    process.env.NODE_ENV = 'test';
    process.env.STORAGE_DRIVER = 'local';
    const service = new StorageService();
    await expect(
      service.save('org', 'employee', Buffer.from('<script>alert(1)</script>').toString('base64'), 'application/pdf'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects executable content masquerading as plain text', async () => {
    process.env.NODE_ENV = 'test';
    process.env.STORAGE_DRIVER = 'local';
    const service = new StorageService();
    await expect(
      service.save('org', 'employee', Buffer.from([0x4d, 0x5a, 0, 1]).toString('base64'), 'text/plain'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
