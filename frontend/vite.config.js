import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function formatBuiltAtStamp(isoOrDate) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) {
    return formatBuiltAtStamp(new Date());
  }
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function readAppVersionMeta() {
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, 'version.json'), 'utf8'),
    );
    const version = `${raw.major ?? 1}.${raw.medium ?? 0}.${raw.minor ?? 0}`;
    const build = Number.isFinite(Number(raw.build)) ? Number(raw.build) : 0;
    const builtAt = raw.builtAt
      ? formatBuiltAtStamp(raw.builtAt)
      : formatBuiltAtStamp(new Date());
    return { version, build, builtAt };
  } catch {
    return {
      version: '1.0.0',
      build: 0,
      builtAt: formatBuiltAtStamp(new Date()),
    };
  }
}

const { version: APP_VERSION, build: APP_BUILD, builtAt: APP_BUILT_AT } =
  readAppVersionMeta();

function readAppGitSha() {
  const fromEnv = String(
    process.env.VITE_APP_GIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || '',
  ).trim();
  if (/^[0-9a-f]{7,40}$/i.test(fromEnv)) {
    return fromEnv.toLowerCase();
  }
  try {
    const sha = execSync('git rev-parse HEAD', {
      cwd: __dirname,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (/^[0-9a-f]{40}$/i.test(sha)) {
      return sha.toLowerCase();
    }
  } catch {
    // Docker/CI checkouts may omit .git
  }
  return 'unknown';
}

const APP_GIT_SHA = readAppGitSha();

const REACT_RUNTIME =
  /[\\/]node_modules[\\/](react|react-dom|scheduler|react-is|use-sync-external-store)([\\/]|$)/;

// Production bundles must share one React instance (react-*, @scope/react, MUI, etc.).
function isReactEcosystemModule(id) {
  if (!id.includes('node_modules')) {
    return false;
  }

  if (id.includes('react-pdf') || id.includes('@react-pdf')) {
    return false;
  }

  if (REACT_RUNTIME.test(id)) {
    return true;
  }

  if (/[\\/]node_modules[\\/]react-/.test(id)) {
    return true;
  }

  if (/[\\/]node_modules[\\/]@react[-\\/]/.test(id)) {
    return true;
  }

  // Scoped packages named .../react ( @iconify/react, @heroicons/react, @emotion/react, etc.)
  if (/[\\/]node_modules[\\/]@[^/]+[\\/]react([\\/]|$)/.test(id)) {
    return true;
  }

  return (
    id.includes('styled-components')
    || id.includes('primereact')
    || id.includes('primeflex')
    || id.includes('primeicons')
    || id.includes('@headlessui')
    || id.includes('react-redux')
    || id.includes('@emotion')
    || id.includes('@mui')
    || id.includes('framer-motion')
    || id.includes('@fullcalendar/react')
    || id.includes('formik')
    || id.includes('@tippyjs')
  );
}

/** Libraries safe to split out — no React peer at runtime. */
function isPureVendorLib(id) {
  if (
    id.includes('apexcharts')
    || id.includes('chart.js')
    || id.includes('d3-array')
    || id.includes('@svg-maps/world')
  ) {
    return 'charts-maps';
  }

  if (id.includes('@fullcalendar') && !id.includes('@fullcalendar/react')) {
    return 'calendar';
  }

  if (id.includes('leaflet') && !id.includes('react-leaflet')) {
    return 'leaflet';
  }

  if (id.includes('i18next') && !id.includes('react-i18next')) {
    return 'i18n';
  }

  if (id.includes('dayjs') || id.includes('flatpickr')) {
    return 'dates';
  }

  if (id.includes('@reduxjs/toolkit') || id.includes('zustand')) {
    return 'state';
  }

  if (id.includes('sweetalert2') && !id.includes('react')) {
    return 'notify';
  }

  if (id.includes('yup')) {
    return 'forms';
  }

  if (id.includes('swiper') || id.includes('simplebar')) {
    return 'ui-misc';
  }

  return undefined;
}

function manualChunks(id) {
  if (!id.includes('node_modules')) {
    return undefined;
  }

  if (id.includes('@react-pdf') || id.includes('react-pdf')) {
    return 'pdf';
  }

  if (isReactEcosystemModule(id)) {
    return 'react-vendor';
  }

  const pureChunk = isPureVendorLib(id);
  if (pureChunk) {
    return pureChunk;
  }

  // Default: keep with React runtime so ForwardRef/useState never read undefined.
  return 'react-vendor';
}

// https://vitejs.dev/config/
export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(APP_VERSION),
    'import.meta.env.VITE_APP_BUILD': JSON.stringify(String(APP_BUILD)),
    'import.meta.env.VITE_APP_BUILT_AT': JSON.stringify(APP_BUILT_AT),
    'import.meta.env.VITE_APP_GIT_SHA': JSON.stringify(APP_GIT_SHA),
  },

  resolve: {
    dedupe: ['react', 'react-dom', 'react-is'],
    alias: [
      {
        find: '@',
        replacement: path.resolve(__dirname, './src'),
      },
    ],
  },

  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script',
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,webp,woff,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [
          /^\/api/,
          /^\/manifest\.webmanifest$/,
          /^\/sw\.js$/,
          /^\/registerSW\.js$/,
          /^\/workbox-.*\.js$/,
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'scm-html-shell',
              networkTimeoutSeconds: 3,
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],

  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8003/',
      '/images': 'http://127.0.0.1:8003/',
    },
  },

  build: {
    modulePreload: {
      resolveDependencies(_filename, deps) {
        return deps.filter((dep) => /react-vendor|\/index-/.test(dep));
      },
    },
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },

  worker: {
    format: 'es',
  },

  esbuild: {
    drop: ['console', 'debugger'],
  },
});
