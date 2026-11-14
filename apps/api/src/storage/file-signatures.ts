/** Largest document accepted, in bytes of file content. */
export const MAX_DOCUMENT_BYTES = 25_000_000;

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const OLE2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

/** Enough leading bytes to recognise every type below. */
export const SIGNATURE_BYTES = 8;

const signatures: Record<string, (head: Buffer) => boolean> = {
  'application/pdf': (head) => head.subarray(0, 5).toString() === '%PDF-',
  'image/png': (head) => head.length >= PNG.length && head.subarray(0, PNG.length).equals(PNG),
  'image/jpeg': (head) => head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff,
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': (head) =>
    head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b,
  'application/msword': (head) => head.length >= OLE2.length && head.subarray(0, OLE2.length).equals(OLE2),
  'text/plain': (head) => !head.includes(0),
};

export const allowedDocumentTypes = Object.keys(signatures);

/** Whether the leading bytes of a file are consistent with the type it claims. Unknown types never match. */
export function matchesFileType(contentType: string, head: Buffer) {
  return signatures[contentType.toLowerCase()]?.(head) ?? false;
}
