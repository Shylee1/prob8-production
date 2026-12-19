import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function prob8Sha256SriPlugin(): Plugin {
  return {
    name: 'prob8-sha256-sri-manifest',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist');
      const assetsDir = path.join(distDir, 'assets');
      if (!fs.existsSync(assetsDir)) return;
      const hashes: Record<string, string> = {};
      for (const file of fs.readdirSync(assetsDir)) {
        if (!file.endsWith('.js') && !file.endsWith('.css')) continue;
        const buf = fs.readFileSync(path.join(assetsDir, file));
        const sha256 = crypto.createHash('sha256').update(buf).digest('base64');
        hashes[`/assets/${file}`] = `sha256-${sha256}`;
      }
      fs.writeFileSync(
        path.join(distDir, 'sri-manifest.json'),
        JSON.stringify({ generatedAt: new Date().toISOString(), algorithm: 'sha256', assets: hashes }, null, 2),
        'utf8'
      );
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png', 'offline.html', 'llms.txt', 'robots.txt'],
        manifest: {
          id: '/',
          name: 'Prob8',
          short_name: 'Prob8',
          description: 'Prob8 — Nationwide Probate Real Estate, Courthouse Intelligence, Multi-Strategy Underwriting, and Relational CRM',
          theme_color: '#08101C',
          background_color: '#050911',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/app\//,
            /^\/internal-admin\//,
            /^\/affiliate\//,
            /^\/shared\//,
          ],
          runtimeCaching: [],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      prob8Sha256SriPlugin(),
    ],
    build: {
      sourcemap: false,
      minify: 'esbuild' as const,
      cssMinify: true,
      rollupOptions: {
        output: {
          codeSplitting: {
            groups: [
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom)[\\/]/ },
              { name: 'vendor-motion', test: /node_modules[\\/](motion|lenis)[\\/]/ },
              { name: 'vendor-map', test: /node_modules[\\/]leaflet[\\/]/ },
              { name: 'vendor-three', test: /node_modules[\\/]three[\\/]/ },
            ],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
