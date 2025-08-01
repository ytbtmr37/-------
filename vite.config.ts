import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// https://vitejs.dev/config/
export default defineConfig({
  // يمكنك إضافة `base: '/'` هنا للتأكيد على أن المسار الأساسي هو الجذر.
  // base: '/', 
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
      },
      manifest: {
        name: 'AI Audio Transcriber',
        short_name: 'AI Transcriber',
        description: 'A simple web app for AI audio transcription.',
        theme_color: '#ffffff',
        icons: [
          {
            src: 'vite.svg', // تأكد من وجود هذا الملف في مجلد public
            sizes: '192x192',
            type: 'image/svg+xml' // أو 'image/png' إذا كان ملف png
          },
          {
            src: 'vite.svg', // تأكد من وجود هذا الملف في مجلد public
            sizes: '512x512',
            type: 'image/svg+xml' // أو 'image/png' إذا كان ملف png
          }
        ]
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./', import.meta.url)) 
    },
  },
  define: {
    'process.env': {} 
  }
});