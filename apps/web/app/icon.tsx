import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

/** The browser-tab icon is the same file as the logo in the app, so they cannot drift apart. */
export default async function Icon() {
  const mark = await readFile(join(process.cwd(), 'public/citisphere-mark.svg'), 'base64');
  const backgroundImage = `url(data:image/svg+xml;base64,${mark})`;
  return new ImageResponse(
    <div style={{ width: 64, height: 64, backgroundImage, backgroundSize: '64px 64px' }} />,
    size,
  );
}
