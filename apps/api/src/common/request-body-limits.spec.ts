import express from 'express';
import request from 'supertest';
import { jsonBodyParser } from './request-body-limits';

const megabytes = (size: number) => 'x'.repeat(size * 1024 * 1024);

describe('jsonBodyParser', () => {
  const app = express();
  app.use(jsonBodyParser());
  app.use((_request, response) => {
    response.status(204).end();
  });

  it('rejects an ordinary JSON body above 1 MB before any handler runs', async () => {
    await request(app)
      .post('/api/v1/auth/login')
      .send({ note: megabytes(2) })
      .expect(413);
  });

  it('still accepts ordinary JSON bodies below the limit', async () => {
    await request(app).post('/api/v1/auth/login').send({ email: 'a@example.com' }).expect(204);
  });

  it('no longer allows large JSON bodies on the document routes, which upload as a raw stream', async () => {
    await request(app)
      .post('/api/v1/documents')
      .send({ contentBase64: megabytes(2) })
      .expect(413);
    await request(app)
      .post('/api/v1/documents/upload')
      .set('Content-Type', 'application/json')
      .send({ contentBase64: megabytes(2) })
      .expect(413);
  });

  it('caps a profile photo upload at 7 MB', async () => {
    await request(app)
      .put('/api/v1/profile/photo')
      .send({ contentBase64: megabytes(6) })
      .expect(204);
    await request(app)
      .put('/api/v1/profile/photo')
      .send({ contentBase64: megabytes(8) })
      .expect(413);
  });

  it('does not widen the limit for look-alike paths', async () => {
    await request(app)
      .put('/api/v1/profile/photo/extra')
      .send({ contentBase64: megabytes(2) })
      .expect(413);
  });
});
