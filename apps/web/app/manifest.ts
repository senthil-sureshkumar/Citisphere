import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CitiSphere',
    short_name: 'CitiSphere',
    description: 'Permission-aware people operations and workforce intelligence.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#4f46e5',
    orientation: 'any',
    categories: ['business', 'productivity'],
    icons: [{ src: '/icon', sizes: '32x32', type: 'image/png' }],
  };
}
