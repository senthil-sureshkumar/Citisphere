import { isPrivateAddress, signWebhook, verifyWebhook, webhookUrlProblem } from './webhook-signing';

describe('webhook signing and URL safety', () => {
  it('signs and verifies, and rejects tampering or a different timestamp', () => {
    const signature = signWebhook('secret', '1700000000', '{"a":1}');
    expect(verifyWebhook('secret', '1700000000', '{"a":1}', signature)).toBe(true);
    expect(verifyWebhook('secret', '1700000000', '{"a":2}', signature)).toBe(false);
    expect(verifyWebhook('secret', '1700000001', '{"a":1}', signature)).toBe(false);
    expect(verifyWebhook('other', '1700000000', '{"a":1}', signature)).toBe(false);
  });

  it('treats internal addresses as private', () => {
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '192.168.0.9',
      '172.16.5.5',
      '169.254.169.254',
      '::1',
      'fd00::1',
      '::ffff:10.0.0.1',
    ])
      expect(isPrivateAddress(address)).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
  });

  it('only accepts public https URLs', async () => {
    expect(await webhookUrlProblem('http://example.com/hook')).toMatch(/https/);
    expect(await webhookUrlProblem('https://127.0.0.1/hook')).toMatch(/public/);
    expect(await webhookUrlProblem('https://user:pw@8.8.8.8/hook')).toMatch(/credentials/);
    expect(await webhookUrlProblem('https://8.8.8.8/hook')).toBeNull();
    expect(await webhookUrlProblem('not a url')).toMatch(/valid/);
    expect(await webhookUrlProblem('http://localhost:9999/x', true)).toBeNull();
  });
});
