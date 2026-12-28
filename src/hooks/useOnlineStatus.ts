import { useEffect, useState } from 'react';

export function useOnlineStatus(): boolean {
  const isBundledApk =
    typeof window !== 'undefined' && window.location.hostname === 'appassets.androidplatform.net';

  const [isOnline, setIsOnline] = useState<boolean>(
    isBundledApk ? true : typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (isBundledApk) {
      setIsOnline(true);
      return;
    }
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [isBundledApk]);

  return isBundledApk ? true : isOnline;
}
