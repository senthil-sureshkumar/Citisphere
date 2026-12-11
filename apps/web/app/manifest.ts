import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CitiSphere',
    short_name: 'CitiSphere',
    description: 'Permission-aware people operations and workforce intelligence.',
    start_url: '/',
    display: 'standalone',
    background_color: '#faf9f8',
    theme_color: '#2e2926',
    orientation: 'any',
    categories: ['business', 'productivity'],
    icons: [{ src: '/icon', sizes: '32x32', type: 'image/png' }],
  };
}
