# Upload architecture: comparison (proposal only, nothing implemented)

Date: 2026-11-12. Scope: employee documents (up to about 25 MB) and profile photos (up to 5 MB).

## Today

Files travel as base64 inside a JSON body (`POST /documents`, `PUT /profile/photo`). The API decodes the whole file in memory, validates it, writes it through `StorageService` (local disk in development, S3 when `STORAGE_DRIVER=s3`) and then creates the database row. Base64 adds a third to the size, so a 25 MB file is a 33 MB request that is parsed as one string. Since the recent body-limit fix these two routes are the only ones that accept more than 1 MB, but they still accept it **before** authentication, because the JSON parser runs ahead of the guards. Downloads already use presigned URLs for S3 (`download-url` route).

Content-type checks are by declared type (a regex on `contentType`) and by size; file contents are not inspected and not scanned for malware.

## Option A: authenticated API upload with streaming

The browser sends the file as `multipart/form-data` (or a raw body with metadata in headers) to the API. A guard authenticates the request first; the handler streams the file to storage while enforcing a hard byte limit and creating the row.

- **Security and authorization:** the existing session, role and tenant checks apply before any bytes are read, so an anonymous caller cannot make the server buffer anything. Authorization stays in one place (the service). The API can sniff the real file type from the first bytes and reject mismatches.
- **File size:** limit enforced per route (for example 25 MB documents, 5 MB photos) while streaming; memory use stays flat, no base64 overhead. Needs a streaming multipart parser (Nest's platform-express uses `multer`; `busboy` for finer control). `multer`'s disk or stream modes avoid holding the file in memory.
- **Storage:** the API writes to storage, so it can compute a checksum, scan, and only then create the row; partial failures are cleaned up in one place (the same try/catch pattern `createDocument` already uses).
- **Deployment:** no new infrastructure. Needs the reverse proxy's body limit and timeout to allow 25 MB; on Vercel in front of Render, Vercel's function body limit applies to the Next.js route handlers but not to the existing rewrite to the API; this must be tested on the real path (not verified).
- **Cost:** API bandwidth and CPU for every upload; for the expected volumes (HR documents) negligible.
- **Malware scanning:** straightforward: stream through ClamAV (a sidecar container with `clamd`) before the row is created, and reject or quarantine. The API owns the whole sequence, so there is no window where an unscanned file is downloadable.
- **Operational complexity:** low. One new dependency (multipart parser) and, optionally, one sidecar.

## Option B: presigned object-storage uploads

The browser asks the API for an upload URL (authenticated, authorized, with the file's declared size and type). The API returns a short-lived presigned `PUT` (or POST policy) and records a pending row. The browser uploads directly to S3 and then tells the API it is done; the API verifies the object and activates the row.

- **Security and authorization:** the API authorizes the request, but the bytes never pass through it. Risks move: the presigned URL is a bearer capability for its lifetime; the size and type can only be limited through the POST policy conditions (`content-length-range`, `Content-Type`), which must be set precisely; the API must confirm the object exists and matches (size, checksum) before the row becomes visible, and must expire orphaned pending uploads. Content sniffing needs a second step after upload.
- **File size:** very large files are cheap for the API; limits come from the policy. Multipart upload for large files adds complexity (not needed at 25 MB).
- **Storage:** requires S3-compatible storage with CORS configured for the web origin. Local development needs MinIO or a local storage fallback, which means two code paths to keep in step (today there is one `StorageService` for both).
- **Deployment:** needs a bucket, CORS, IAM for presigning and for the verify step, and lifecycle rules for abandoned uploads. The app already supports S3 for downloads, so some of this exists.
- **Cost:** removes upload traffic from the API; S3 request and storage costs are the same as today. Real savings only appear at volumes this product does not have yet.
- **Malware scanning:** an asynchronous step: S3 event, a scanner (ClamAV worker or a managed scanning service), then flip the row from `PENDING` to `AVAILABLE` or `QUARANTINED`. The row must not be downloadable until scanned, which adds a state machine and a place where the UI shows "scanning".
- **Operational complexity:** higher: a pending/available/quarantined lifecycle, a cleanup job, event wiring, two storage code paths, and more failure modes (upload succeeded but the confirmation call never arrived).

## Comparison

|                            | A. Authenticated streaming  | B. Presigned                      |
| -------------------------- | --------------------------- | --------------------------------- |
| Anonymous resource use     | None (auth first)           | None (API only issues URLs)       |
| Authorization enforcement  | One place, before bytes     | At issue time and at confirm time |
| Memory/CPU on API          | Flat with streaming         | Minimal                           |
| Size handling              | Byte limit while streaming  | Policy conditions on the bucket   |
| Local development          | Same as production          | Needs MinIO or a second path      |
| Malware scanning           | Inline, simple              | Async, needs states and events    |
| New infrastructure         | None (optional ClamAV)      | Bucket CORS, events, cleanup job  |
| Failure modes              | Few, handled in one handler | More (orphans, missing confirm)   |
| Fit for 25 MB HR documents | Good                        | Over-engineered today             |

## Recommendation

Choose **A** for now. It closes the remaining gap (large bodies accepted before sign-in) with the least new machinery, keeps authorization and cleanup in the existing service, works identically in development and production, and makes inline scanning simple. Keep the storage interface narrow (`save(stream)`, `read`, `remove`, `downloadUrl`) so that **B** can be added later behind it if volumes, file sizes (video, large scans) or cost ever justify it.

**If A is approved, a first slice would be:** add a multipart route beside the existing JSON route; authenticate first; stream to storage with a hard limit; sniff the type; record `uploadedByUserId` (already added); switch the web upload to it; then remove the 35 MB JSON allowance. Each step gets an API E2E: anonymous 401 before bytes are read, oversize 413, wrong type 400, cross-tenant 404, and storage cleanup on database failure.

**Not verified:** behaviour of body-size limits across the real Vercel to Render path.

## Implemented: authenticated streaming upload for documents (option A)

Approved and implemented for **document uploads only**. Profile photos still use the JSON route (5 MB). Presigned uploads are not implemented and stay documented above for later.

**Endpoint:** `POST /api/v1/documents/upload?category=…&title=…&fileName=…[&employeeId=…]` with the file itself as the request body and its type in `Content-Type`. It replaces `POST /documents` (JSON with base64), which was removed together with its 35 MB parser allowance, so no route accepts more than 1 MB of JSON before sign-in any more except the 7 MB photo route.

**Order of checks, all before a byte of the body is read:**

1. Session authentication (the global guard). The route has no `@Roles` and is listed in `route-access.manifest.ts` as service-scoped, like the route it replaces.
2. Query validation (category, title, file name, optional employee id).
3. Authorization: uploading to another employee's record needs organization HR (403); the employee must exist in the caller's organization (404 otherwise, so another tenant's identifiers are never confirmed).
4. Declared `Content-Type` must be one of the six allowed types (415).
5. `Content-Length` is required (411), must be at least 1 byte, and at most 25,000,000 (413).

A small module middleware sets `Connection: close` on this route, so a refused request is answered and its unread body is dropped instead of being drained by the server.

**Streaming and cleanup (`StorageService.saveStream`, `UploadGuard`):**

- The body goes through a guard that counts bytes as they pass, rejects a stream longer than it declared, rejects one that ends short, and checks the first bytes against the declared type (PDF, PNG, JPEG, Word, plain text without binary bytes; the same signatures as before, now shared by documents and photos in `file-signatures.ts`).
- Local storage writes to `<key>.part` and renames to the final key only after the whole file is accepted; any failure or client disconnect removes the `.part` file. S3 uses a single `PutObject` with the declared length, so a failed or aborted upload stores no object. The database row is created only after storage succeeds, and removed storage if the row cannot be created (as before). Memory use is flat: the file is never held whole.
- Auditing and ownership are unchanged: `EMPLOYEE_DOCUMENT_ADDED` is written, the uploader is recorded (`uploadedByUserId`), and the deletion rule from the provenance fix applies to streamed uploads.

**Tests** (`apps/api/test/document-upload.e2e.ts`, 11 tests, run against PostgreSQL with a temporary storage directory): unauthenticated request with an oversized declared length gets 401 and stores nothing; valid upload stored byte-for-byte, uploader recorded, audited, no `.part` file left; HR can upload for an employee while another employee and an executive get 403; another tenant's employee id gets 404; declared length over the limit gets 413 and nothing is stored; body longer than declared is refused; disallowed content types get 415; content that does not match its type gets 400; empty body and missing title get 400; a client that disconnects part-way leaves no row and no file; the deletion rule holds for streamed uploads. Browser suite: a 12 MB upload through the web app's proxy succeeds and a 26 MB one gets 413.

**Finding that affects deployment.** Next.js buffers a proxied request body and cuts it off at 10 MB by default. Through the `/api/citisphere` rewrite a 12 MB upload arrived truncated and the API answered "The upload was interrupted". The same limit applied to the old JSON route, so uploads above about 10 MB likely failed through the web proxy before. `next.config.ts` now sets `experimental.proxyClientMaxBodySize: '26mb'`. Two consequences: the proxy hop still buffers up to 26 MB in the web server's memory (the API itself streams), and the **hosted Vercel path is not verified**: Vercel imposes its own body-size limits on requests it proxies, which this local test cannot show. If Vercel rejects large bodies, the options are to send uploads straight to the API origin (CORS and cookie settings needed) or to move to presigned uploads, which is the case where option B becomes worthwhile.

## Hosting readiness (intended platform: Vercel for the web app, Render for the API, S3 for files)

Local success does not prove the hosted path works. What is known and what is not, as of 2026-11-12:

| Hop                                           | What is documented                                                                                                                                                                                                                                                                                                                                                                                                                                  | Status for a 25 MB upload                                                                                                                                                                                         |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser to Vercel (`/api/citisphere` rewrite) | Vercel documents a **4.5 MB** request and response body limit for Vercel Functions, answered with 413 `FUNCTION_PAYLOAD_TOO_LARGE` ([limits](https://vercel.com/docs/functions/limitations)). The rewrites page ([rewrites](https://vercel.com/docs/routing/rewrites)) says nothing about body size, and neither page says whether a rewrite to an external origin counts as a Function. Routing Middleware has a separate, lower documented limit. | **Not verified. High risk.** If the 4.5 MB limit applies, uploads over about 4.5 MB fail in production while working locally.                                                                                     |
| Vercel to Render                              | No documented body limit for Vercel's proxying to an external origin.                                                                                                                                                                                                                                                                                                                                                                               | Not verified                                                                                                                                                                                                      |
| Render web service                            | Render documents up to 100 minutes for an HTTP request ([Render vs Vercel](https://render.com/docs/render-vs-vercel-comparison)). An old community answer says there is no request size limit; other reports mention 413 from the proxy. No current official body-size statement found.                                                                                                                                                             | Not verified. Timeout is not a concern at 25 MB.                                                                                                                                                                  |
| API to S3                                     | `PutObject` with a stream and a known `ContentLength` (what the code does).                                                                                                                                                                                                                                                                                                                                                                         | **Not verified.** I could not obtain an S3-compatible test server here (the MinIO images were not pullable), so the S3 branch of `saveStream` has been type-checked but not run. The local-disk branch is tested. |

`next.config.ts` raising `proxyClientMaxBodySize` only affects a Next.js server you run yourself. It does nothing on Vercel.

**What to do before production (needs a deployed preview, which I cannot create):**

1. Deploy a preview of the web app and the API with S3 configured (a throwaway bucket).
2. From a signed-in browser session, upload files of 1 MB, 4 MB, 5 MB and 25 MB through the web app. A 413 with `FUNCTION_PAYLOAD_TOO_LARGE` at about 4.5 MB means the Vercel limit applies.
3. If it applies, the options are (a) send the upload request directly to the API origin from the browser (needs the API's CORS origin, a cookie that works cross-site or a short-lived upload token, and the same authentication checks); (b) switch documents to presigned uploads (option B above), which is the case where it becomes worthwhile; (c) lower the supported size to what the platform accepts.
4. Run the same 25 MB upload against the S3 bucket and confirm an aborted upload leaves no object.

Until step 2 is done, treat document uploads larger than about 4 MB as unsupported in production, and tell users the limit.
