import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'NAKAMA FAMILY',
        short_name: 'NAKAMA KAS',
        description: 'Sistem Catatan Kas Privat Keluarga NAKAMA',
        theme_color: '#070609',
        background_color: '#070609',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icon-512.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
});