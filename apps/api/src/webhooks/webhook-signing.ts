import { createHmac, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export const WEBHOOK_EVENTS = ['leave.approved', 'leave.rejected', 'webhook.test'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** Signature over `${timestamp}.${body}`; the timestamp is part of the signed text so a captured delivery cannot be replayed later. */
export function signWebhook(secret: string, timestamp: string, body: string) {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
}

export function verifyWebhook(secret: string, timestamp: string, body: string, signature: string) {
  const expected = Buffer.from(signWebhook(secret, timestamp, body));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function isPrivateAddress(address: string) {
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  const value = address.toLowerCase();
  if (value.startsWith('::ffff:')) return isPrivateAddress(value.slice(7));
  return (
    value === '::1' || value === '::' || value.startsWith('fc') || value.startsWith('fd') || value.startsWith('fe80')
  );
}

/** Webhooks must go to public HTTPS addresses, so a hostile URL cannot be used to reach internal services. */
export async function webhookUrlProblem(url: string, allowLocal = false): Promise<string | null> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return 'Enter a valid URL';
  }
  if (allowLocal)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? null : 'Use an http or https URL';
  if (parsed.protocol !== 'https:') return 'Webhook URLs must use https';
  if (parsed.username || parsed.password) return 'The URL must not contain credentials';
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host)
    ? [host]
    : await lookup(host, { all: true }).then(
        (found) => found.map((entry) => entry.address),
        () => [] as string[],
      );
  if (!addresses.length) return 'The host could not be resolved';
  if (addresses.some(isPrivateAddress)) return 'Webhook URLs must point to a public address';
  return null;
}
