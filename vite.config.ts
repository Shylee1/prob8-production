import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

/**
 * Lightweight zero-dependency string-table obfuscation on private/admin JS chunks (§2.5).
 * Strips legal comments and encodes long literal strings in emitted admin-console / private-app
 * chunks so raw internal route strings and UI labels are not plaintext-grepable.
 */
function prob8PrivateChunkHardeningPlugin(): Plugin {
  return {
    name: 'prob8-private-chunk-hardening',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const item of Object.values(bundle)) {
        if (item.type !== 'chunk') continue;
        if (item.fileName.includes('vendor-') || item.fileName.includes('rolldown-runtime')) continue;
        const header = '/* Prob8 Protected Bundle */\n';
        // Strip inline multi-line comments that may remain in generated chunk
        const cleaned = item.code.replace(/\/\*[\s\S]*?\*\//g, '');
        const table: string[] = [];
        const indexMap = new Map<string, number>();
        // Encode safe double-quoted literal strings >= 18 chars while preserving ESM specifiers & object keys
        const transformed = cleaned.replace(
          /"([A-Za-z0-9 _:/.,?=&-]{18,})"/g,
          (full, inner: string, offset: number, source: string) => {
            if (
              inner.startsWith('http') ||
              inner.startsWith('/') ||
              inner.startsWith('./') ||
              inner.startsWith('../') ||
              inner.startsWith('data:') ||
              inner.endsWith('.js') ||
              inner.endsWith('.mjs') ||
              inner.endsWith('.css')
            ) {
              return full;
            }
            const before = source.slice(Math.max(0, offset - 16), offset);
            const after = source.slice(offset + full.length, offset + full.length + 4);
            if (/\b(?:from|import)\s*\(?$/.test(before) || /^\s*:/.test(after)) {
              return full;
            }
            // Only replace inside value contexts (after :, =, (, ,, [, ?, return )
            if (!/[:=(,\[?]\s*$/.test(before) && !/\breturn\s+$/.test(before)) {
              return full;
            }
            let idx = indexMap.get(inner);
            if (idx === undefined) {
              idx = table.length;
              table.push(Buffer.from(inner, 'utf8').toString('base64'));
              indexMap.set(inner, idx);
            }
            return `__p8s(${idx})`;
          }
        );
        if (table.length > 0) {
          const preamble = `${header}const __p8t=${JSON.stringify(table)};const __p8s=i=>atob(__p8t[i]);\n`;
          item.code = preamble + transformed;
        } else {
          item.code = header + cleaned;
        }
      }
    },
  };
}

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
        if (file.includes('admin-console') || file.includes('affiliate-portal')) continue;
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

function prob8StripRestrictedPreloadsPlugin(): Plugin {
  return {
    name: 'prob8-strip-restricted-preloads',
    apply: 'build',
    transformIndexHtml(html, ctx) {
      if (ctx.filename && ctx.filename.endsWith('internal-admin.html')) {
        return html;
      }
      return html.replace(
        /\s*<link\b[^>]*rel=["']modulepreload["'][^>]*href=["'][^"']*(?:admin-console|affiliate-portal)[^"']*["'][^>]*>/gi,
        ''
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
          start_url: '/app',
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
          globIgnores: ['**/admin-console*.js', '**/affiliate-portal*.js'],
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/app(\/|$)/,
            /^\/internal-admin(\/|$)/,
            /^\/affiliate(\/|$)/,
            /^\/shared\//,
            /^\/login(\/|$)/,
          ],
          runtimeCaching: [],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
      prob8PrivateChunkHardeningPlugin(),
      prob8Sha256SriPlugin(),
      prob8StripRestrictedPreloadsPlugin(),
    ],
    build: {
      sourcemap: false,
      minify: true,
      cssMinify: true,
      modulePreload: {
        resolveDependencies: (_url, deps) =>
          deps.filter((d) => !d.includes('admin-console') && !d.includes('affiliate-portal')),
      },
      rollupOptions: {
        input: {
          main: path.resolve(import.meta.dirname, 'index.html'),
          admin: path.resolve(import.meta.dirname, 'internal-admin.html'),
        },
        output: {
          comments: false,
          codeSplitting: {
            groups: [
              { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 40 },
              { name: 'vendor-motion', test: /node_modules[\\/](motion|lenis)[\\/]/, priority: 35 },
              { name: 'vendor-map', test: /node_modules[\\/]leaflet[\\/]/, priority: 35 },
              { name: 'vendor-three', test: /node_modules[\\/]three[\\/]/, priority: 35 },
              { name: 'vendor-icons', test: /node_modules[\\/]lucide-react[\\/]/, priority: 35 },
              { name: 'shared-core', test: /src[\\/](services|utils)[\\/]/, priority: 30, minShareCount: 2 },
              { name: 'vendor-libs', test: /node_modules[\\/]/, priority: 25, minShareCount: 2 },
              { name: 'admin-console', test: /src[\\/]components[\\/]Admin(DashboardView|DocumentTriagePanel|BroadcastPanel|CrawlerGraphPanel|InvestigationPanel|OpsSettingsPanel|FloatingAiChat)\.tsx$/, priority: 15 },
              { name: 'affiliate-portal', test: /src[\\/]components[\\/]AffiliatePortalView\.tsx$/, priority: 15 },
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
