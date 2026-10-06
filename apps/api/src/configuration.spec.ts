import { assertRuntimeConfiguration } from './configuration';

describe('runtime configuration', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('permits the local development defaults', () => {
    process.env.NODE_ENV = 'development';
    expect(() => assertRuntimeConfiguration()).not.toThrow();
  });

  it('rejects placeholder production secrets', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://db/app';
    process.env.WEB_ORIGIN = 'https://app.example.test';
    process.env.PLATFORM_ADMIN_EMAIL = 'operator@example.test';
    process.env.PLATFORM_ADMIN_PASSWORD = 'a-secure-admin-password';
    process.env.PLATFORM_TOKEN_SECRET = 'replace-with-at-least-32-random-characters';
    process.env.ENGAGEMENT_ANONYMITY_SECRET = '12345678901234567890123456789012';
    process.env.METRICS_TOKEN = '12345678901234567890123456789012';
    process.env.STORAGE_DRIVER = 's3';
    process.env.S3_BUCKET = 'documents';
    process.env.S3_REGION = 'ap-south-1';
    process.env.S3_ACCESS_KEY_ID = 'key';
    process.env.S3_SECRET_ACCESS_KEY = 'secret';
    expect(() => assertRuntimeConfiguration()).toThrow('PLATFORM_TOKEN_SECRET');
  });

  it('fails fast when embedded production email credentials are missing', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://db/app';
    process.env.WEB_ORIGIN = 'https://app.citisphere.test';
    process.env.PLATFORM_ADMIN_EMAIL = 'operator@citisphere.test';
    process.env.PLATFORM_ADMIN_PASSWORD = 'a-secure-admin-password';
    process.env.PLATFORM_TOKEN_SECRET = '12345678901234567890123456789012';
    process.env.ENGAGEMENT_ANONYMITY_SECRET = '22345678901234567890123456789012';
    process.env.METRICS_TOKEN = '32345678901234567890123456789012';
    process.env.STORAGE_DRIVER = 's3';
    process.env.S3_BUCKET = 'documents';
    process.env.S3_REGION = 'ap-south-1';
    process.env.S3_ACCESS_KEY_ID = 'key';
    process.env.S3_SECRET_ACCESS_KEY = 'secret';
    process.env.EMAIL_DELIVERY_MODE = 'embedded';
    delete process.env.SMTP_HOST;
    expect(() => assertRuntimeConfiguration()).toThrow('SMTP_HOST');
  });

  it('accepts complete embedded SMTP production configuration', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://db/app';
    process.env.WEB_ORIGIN = 'https://app.citisphere.test';
    process.env.PLATFORM_ADMIN_EMAIL = 'operator@citisphere.test';
    process.env.PLATFORM_ADMIN_PASSWORD = 'a-secure-admin-password';
    process.env.PLATFORM_TOKEN_SECRET = '12345678901234567890123456789012';
    process.env.ENGAGEMENT_ANONYMITY_SECRET = '22345678901234567890123456789012';
    process.env.METRICS_TOKEN = '32345678901234567890123456789012';
    process.env.STORAGE_DRIVER = 's3';
    process.env.S3_BUCKET = 'documents';
    process.env.S3_REGION = 'ap-south-1';
    process.env.S3_ACCESS_KEY_ID = 'key';
    process.env.S3_SECRET_ACCESS_KEY = 'secret';
    process.env.EMAIL_DELIVERY_MODE = 'embedded';
    process.env.SMTP_HOST = 'smtp.example.test';
    process.env.SMTP_PORT = '2525';
    process.env.SMTP_SECURE = 'false';
    process.env.SMTP_USER = 'smtp-user';
    process.env.SMTP_PASSWORD = 'smtp-password';
    process.env.SMTP_FROM = 'CitiSphere <no-reply@citisphere.test>';
    expect(() => assertRuntimeConfiguration()).not.toThrow();
  });
});
