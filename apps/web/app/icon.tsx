/* eslint-disable @next/next/no-img-element -- ImageResponse draws a plain image, not a page element. */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const size = { width: 64, height: 64 };
export const contentType = 'image/png';

/** The browser-tab icon is the same file as the logo in the app, so they cannot drift apart. */
export default async function Icon() {
  const mark = await readFile(join(process.cwd(), 'public/citisphere-mark.svg'), 'base64');
  return new ImageResponse(<img src={`data:image/svg+xml;base64,${mark}`} width={64} height={64} alt="" />, size);
}
