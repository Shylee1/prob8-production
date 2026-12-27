import { useEffect, useState } from 'react';

export interface AppVersionInfo {
  version: string;
  buildId: string;
  releasedAt: string;
  releaseNotes: string[];
}

export function useAppVersion() {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState<AppVersionInfo | null>(null);

  useEffect(() => {
    let active = true;
    let initial: string | null = null;

    const check = async () => {
      try {
        const resp = await fetch('/api/version', { cache: 'no-store' });
        if (!resp.ok || !active) return;
        const data = (await resp.json()) as { ok?: boolean } & AppVersionInfo;
        if (!data.ok || !data.version || !active) return;
        if (!initial) {
          initial = data.version;
          setCurrentVersion(data.version);
        } else if (data.version !== initial) {
          setUpdateAvailable(data);
        }
      } catch {
        // Non-fatal offline check
      }
    };

    void check();
    const timer = window.setInterval(() => void check(), 5 * 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const applyUpdate = () => {
    const cacheStorage = typeof window !== 'undefined' ? window.caches : undefined;
    if (cacheStorage) {
      void cacheStorage
        .keys()
        .then((keys) => Promise.all(keys.map((k) => cacheStorage.delete(k))))
        .finally(() => {
          window.location.reload();
        });
      return;
    }
    window.location.reload();
  };

  return { currentVersion, updateAvailable, applyUpdate, dismissUpdate: () => setUpdateAvailable(null) };
}
