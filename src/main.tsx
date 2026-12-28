import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { cleanupLegacyCaches } from './packs/packStore';

// Purge any legacy v1 caches from earlier builds so updated packs and scripts always load cleanly
void cleanupLegacyCaches();

// Inside the bundled Android APK (WebViewAssetLoader), all assets & compiler packs are local.
const isBundledApk =
  typeof window !== 'undefined' && window.location.hostname === 'appassets.androidplatform.net';

if (!isBundledApk) {
  // Register offline-first PWA Service Worker and activate updates immediately
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
