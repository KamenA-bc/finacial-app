import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Finance Tracker – Лични финанси',
    short_name: 'Финанси',
    description: 'Персонален тракер за приходи и разходи.',
    lang: 'bg',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#faf9f7',
    theme_color: '#faf9f7',
    categories: ['finance', 'productivity'],
    prefer_related_applications: false,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icon-512-monochrome.png', sizes: '512x512', type: 'image/png', purpose: 'monochrome' },
    ],
    shortcuts: [
      {
        name: 'Добави разход',
        short_name: 'Разход',
        description: 'Бързо добавяне на нов разход',
        url: '/?tab=expense',
        icons: [{ src: '/icons/shortcut-add-96.png', sizes: '96x96', type: 'image/png' }],
      },
      {
        name: 'Сканирай касова бележка',
        short_name: 'Сканирай',
        description: 'Отвори QR скенера за касови бележки',
        url: '/?scan=1',
        icons: [{ src: '/icons/shortcut-scan-96.png', sizes: '96x96', type: 'image/png' }],
      },
    ],
  };
}
