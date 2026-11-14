import express from 'express';
import type { RequestHandler } from 'express';

/**
 * JSON bodies are parsed before authentication, so the limit applies to anonymous callers too. Most endpoints
 * take a few kilobytes, so the default is small. Only the profile photo still carries a base64 file inside JSON;
 * keep its limit in step with the `contentBase64` MaxLength in `workforce.dto.ts` (5 MB of file content, base64
 * adds a third). Documents are uploaded as a raw stream to `POST /documents/upload` and never pass through here.
 */
const DEFAULT_LIMIT = '1mb';

const uploadRoutes = [
  { method: 'PUT', path: '/api/v1/profile/photo', parser: express.json({ limit: '7mb' }) },
] as const;

const defaultParser = express.json({ limit: DEFAULT_LIMIT });

export function jsonBodyParser(): RequestHandler {
  return (request, response, next) => {
    const path = request.path.replace(/\/+$/, '');
    const upload = uploadRoutes.find((route) => route.method === request.method && route.path === path);
    (upload?.parser ?? defaultParser)(request, response, next);
  };
}
