import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CitiSphere Alpha',
    short_name: 'CitiSphere',
    description: 'Permission-aware people operations and workforce intelligence.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f5f6f2',
    theme_color: '#5d78c9',
    orientation: 'any',
    categories: ['business', 'productivity'],
    icons: [{ src: '/icon', sizes: '32x32', type: 'image/png' }],
  };
}
