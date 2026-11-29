import type { MetadataRoute } from 'next';

/** Lets the site be added to a phone's home screen with the app icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Baby Wardrobe',
    short_name: 'Baby Wardrobe',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#faf6ef',
    theme_color: '#4f7152',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
