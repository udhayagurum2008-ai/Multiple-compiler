import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { cleanupLegacyCaches } from './packs/packStore';

// Purge any legacy v1 caches from earlier builds so updated packs and scripts always load cleanly
void cleanupLegacyCaches();

// Register offline-first PWA Service Worker and activate updates immediately
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    void updateSW(true);
  },
});

createRoot(document.getElementById('root')!).render(<App />);
