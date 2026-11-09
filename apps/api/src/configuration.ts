const PLACEHOLDER_MARKERS = ['replace-', 'change-me', 'example', 'local-only', 'development', 'generate', 'your_'];
import { isProductionLike } from './runtime-environment';

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required in production`);
  return value;
}

function strongSecret(name: string) {
  const value = required(name);
  if (value.length < 32 || PLACEHOLDER_MARKERS.some((marker) => value.toLowerCase().includes(marker))) {
    throw new Error(`${name} must be a non-placeholder secret containing at least 32 characters`);
  }
}

function validPositiveInteger(name: string, fallback: number, maximum: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > maximum)
    throw new Error(`${name} must be an integer between 1 and ${maximum}`);
}

export function assertRuntimeConfiguration() {
  validPositiveInteger('PORT', 4000, 65_535);
  validPositiveInteger('SESSION_TTL_DAYS', 7, 30);
  if (!isProductionLike()) return;

  required('DATABASE_URL');
  required('PLATFORM_ADMIN_EMAIL');
  const adminPassword = required('PLATFORM_ADMIN_PASSWORD');
  if (adminPassword.length < 16 || PLACEHOLDER_MARKERS.some((marker) => adminPassword.toLowerCase().includes(marker))) {
    throw new Error('PLATFORM_ADMIN_PASSWORD must be a non-placeholder value containing at least 16 characters');
  }
  for (const name of ['PLATFORM_TOKEN_SECRET', 'ENGAGEMENT_ANONYMITY_SECRET', 'METRICS_TOKEN']) strongSecret(name);

  const origins = required('WEB_ORIGIN')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (
    !origins.length ||
    origins.some((origin) => {
      try {
        return new URL(origin).protocol !== 'https:';
      } catch {
        return true;
      }
    })
  )
    throw new Error('WEB_ORIGIN must contain valid HTTPS origins in production');

  if ((process.env.STORAGE_DRIVER ?? '').toLowerCase() !== 's3')
    throw new Error('Production document storage requires STORAGE_DRIVER=s3');
  for (const name of ['S3_BUCKET', 'S3_REGION']) required(name);
  const accessKey = process.env.S3_ACCESS_KEY_ID || process.env.AWS_ACCESS_KEY_ID;
  const secretKey = process.env.S3_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY;
  if (!accessKey && !process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI && !process.env.AWS_WEB_IDENTITY_TOKEN_FILE) {
    throw new Error('Production S3 storage requires workload identity or S3_ACCESS_KEY_ID');
  }
  if (Boolean(accessKey) !== Boolean(secretKey))
    throw new Error('S3 access key and secret key must be configured together');

  const emailMode = required('EMAIL_DELIVERY_MODE').toLowerCase();
  if (!['embedded', 'worker'].includes(emailMode))
    throw new Error('EMAIL_DELIVERY_MODE must be embedded or worker in production');
  if (emailMode === 'embedded') {
    required('SMTP_HOST');
    const smtpPort = Number(required('SMTP_PORT'));
    if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65_535)
      throw new Error('SMTP_PORT must be a valid TCP port');
    if (!['true', 'false'].includes(required('SMTP_SECURE').toLowerCase()))
      throw new Error('SMTP_SECURE must be true or false');
    required('SMTP_USER');
    required('SMTP_PASSWORD');
    required('SMTP_FROM');
  }
}
