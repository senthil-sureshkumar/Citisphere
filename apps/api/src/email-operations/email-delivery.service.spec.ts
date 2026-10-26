const mockSendMail = jest.fn();
jest.mock('nodemailer', () => ({
  __esModule: true,
  default: { createTransport: () => ({ sendMail: mockSendMail }) },
}));

import { EmailDeliveryService, renderEmail } from './email-delivery.service';

describe('email delivery rendering', () => {
  it('escapes untrusted template fields without logging or returning credentials', () => {
    const result = renderEmail({
      id: 'outbox-1',
      recipient: 'employee@example.test',
      subject: 'Activate',
      template: 'EMPLOYEE_ACTIVATION',
      payload: {
        firstName: '<script>alert(1)</script>',
        organizationName: 'Example & Co',
        activationUrl: 'https://app.example.test/activate?token=a&next=b',
      },
      attempts: 0,
    });
    expect(result.html).toContain('&lt;script&gt;');
    expect(result.html).toContain('Example &amp; Co');
    expect(result.html).not.toContain('<script>alert(1)</script>');
    expect(result).not.toHaveProperty('password');
  });

  it('rejects unknown templates instead of sending ambiguous content', () => {
    expect(() =>
      renderEmail({
        id: 'outbox-2',
        recipient: 'employee@example.test',
        subject: 'Unknown',
        template: 'UNKNOWN',
        payload: {},
        attempts: 0,
      }),
    ).toThrow('Unsupported email template');
  });

  it.each([
    ['EMAIL_VERIFICATION', 'Verify your email'],
    ['PASSWORD_RESET_OTP', 'Reset your password'],
  ])('renders the %s OTP template without exposing infrastructure credentials', (template, heading) => {
    const result = renderEmail({
      id: 'outbox-otp',
      recipient: 'employee@example.test',
      subject: heading,
      template,
      payload: { firstName: 'Ari', organizationName: 'Northstar Labs', code: '123456', expiresInMinutes: 10 },
      attempts: 0,
    });
    expect(result.html).toContain(heading);
    expect(result.text).toContain('123456');
    expect(JSON.stringify(result)).not.toContain('SMTP_PASSWORD');
  });

  it('preserves durable retry state when SMTP delivery fails', async () => {
    const originalMode = process.env.EMAIL_DELIVERY_MODE;
    process.env.EMAIL_DELIVERY_MODE = 'embedded';
    mockSendMail.mockRejectedValueOnce(new Error('provider unavailable'));
    const update = jest.fn().mockResolvedValue({});
    const queryRaw = jest
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'outbox-3',
          recipient: 'employee@example.test',
          subject: 'Security notice',
          template: 'SECURITY_NOTICE',
          payload: { firstName: 'Ari', action: 'Your password changed.' },
          attempts: 0,
        },
      ])
      .mockResolvedValueOnce([]);
    const transaction = { $executeRaw: jest.fn(), $queryRaw: queryRaw, emailOutbox: { update } };
    const prisma = {
      $transaction: (callback: (client: typeof transaction) => unknown) => callback(transaction),
      emailOutbox: { update },
    };
    const service = new EmailDeliveryService(prisma as never);
    await service.drain();
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'outbox-3' },
        data: expect.objectContaining({ status: 'PENDING', lastError: 'provider unavailable' }),
      }),
    );
    process.env.EMAIL_DELIVERY_MODE = originalMode;
  });

  it('redacts a delivered OTP payload after SMTP accepts the message', async () => {
    const originalMode = process.env.EMAIL_DELIVERY_MODE;
    process.env.EMAIL_DELIVERY_MODE = 'embedded';
    mockSendMail.mockResolvedValueOnce({ messageId: 'provider-1' });
    const update = jest.fn().mockResolvedValue({});
    const queryRaw = jest
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'outbox-otp',
          recipient: 'employee@example.test',
          subject: 'Verify email',
          template: 'EMAIL_VERIFICATION',
          payload: { firstName: 'Ari', organizationName: 'Northstar Labs', code: '123456' },
          attempts: 0,
        },
      ])
      .mockResolvedValueOnce([]);
    const transaction = { $executeRaw: jest.fn(), $queryRaw: queryRaw, emailOutbox: { update } };
    const prisma = {
      $transaction: (callback: (client: typeof transaction) => unknown) => callback(transaction),
      emailOutbox: { update },
    };
    await new EmailDeliveryService(prisma as never).drain();
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'outbox-otp' },
        data: expect.objectContaining({ status: 'SENT', payload: { redacted: true } }),
      }),
    );
    process.env.EMAIL_DELIVERY_MODE = originalMode;
  });
});
