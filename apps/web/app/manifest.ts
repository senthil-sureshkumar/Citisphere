import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CitiSphere',
    short_name: 'CitiSphere',
    description: 'Permission-aware people operations and workforce intelligence.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f6f7f9',
    theme_color: '#3f51d9',
    orientation: 'any',
    categories: ['business', 'productivity'],
    icons: [{ src: '/icon', sizes: '32x32', type: 'image/png' }],
  };
}
