import { expect, test } from '@playwright/test';
import { accounts, signInAs } from './support/accounts';

/** A PDF header followed by padding, so the type check passes and the size is controlled. */
const pdfOfSize = (bytes: number) => Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(bytes - 9, 0x20)]);

test.describe('document upload through the web proxy', () => {
  test('streams a document larger than the old JSON limits through the app and lets its owner delete it', async ({
    page,
  }) => {
    await signInAs(page, accounts.hr);
    const query = new URLSearchParams({ title: 'Large fixture', category: 'OTHER', fileName: 'large.pdf' });
    const uploaded = await page.request.post(`/api/citisphere/documents/upload?${query}`, {
      headers: { 'Content-Type': 'application/pdf' },
      data: pdfOfSize(12_000_000),
    });
    expect(uploaded.status()).toBe(201);
    const document = await uploaded.json();
    expect(document.sizeBytes).toBe(12_000_000);

    const removed = await page.request.delete(`/api/citisphere/documents/${document.id}`);
    expect(removed.status()).toBe(200);
  });

  test('refuses an upload over 25 MB before reading it', async ({ page }) => {
    await signInAs(page, accounts.hr);
    const query = new URLSearchParams({ title: 'Too large', category: 'OTHER', fileName: 'big.pdf' });
    const response = await page.request.post(`/api/citisphere/documents/upload?${query}`, {
      headers: { 'Content-Type': 'application/pdf' },
      data: pdfOfSize(26_000_000),
    });
    expect(response.status()).toBe(413);
  });
});
