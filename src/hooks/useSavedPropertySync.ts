import { useEffect, useRef } from 'react';
import { apiFetch } from '../services/dataService';
import type { CourtClerkNote, PipelineDeal } from '../types';

const IDB_NAME = 'prob8_device_cache_v1';
const IDB_STORE = 'saved_deals';

async function openDeviceCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function pushSavedDealsToDevice(userEmail: string, deals: PipelineDeal[]): Promise<void> {
  const db = await openDeviceCacheDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    store.put({
      id: `deals:${userEmail.toLowerCase()}`,
      deals,
      syncedAt: new Date().toISOString(),
    });
  } catch {
    // ignore storage failures on constrained private tabs
  } finally {
    db.close();
  }
}

export interface DealDeltaResult {
  caseNumber: string;
  status: 'active' | 'no_longer_available' | 'reentered_probate';
  docketStage?: string;
  clerkNote?: CourtClerkNote;
  updatedAt: string;
}

/**
 * Automated Device Property Sync Hook:
 * 1) Pushes the user's saved Pipeline & Portfolio property data into IndexedDB on their device.
 * 2) Subscribes to courthouse delta updates (SSE / background polling) so saved deals update
 *    automatically on the device—triggering unavailable warnings, clerk docket notes, or
 *    re-entry alerts on archived properties.
 */
export function useSavedPropertySync(
  userEmail: string | null,
  deals: PipelineDeal[],
  onDeltasReceived: (deltas: DealDeltaResult[]) => void
) {
  const latestDealsRef = useRef<PipelineDeal[]>(deals);
  latestDealsRef.current = deals;
  const callbackRef = useRef(onDeltasReceived);
  callbackRef.current = onDeltasReceived;

  // Push saved properties locally whenever deals update
  useEffect(() => {
    if (!userEmail) return;
    void pushSavedDealsToDevice(userEmail, deals);
  }, [userEmail, deals]);

  // Listen to real-time SSE + periodic delta check for tracked case numbers
  useEffect(() => {
    if (!userEmail || typeof window === 'undefined') return;

    const runDeltaCheck = async () => {
      const current = latestDealsRef.current;
      if (current.length === 0) return;
      const caseNumbers = Array.from(
        new Set(current.map((d) => d.property.probateCaseNumber).filter(Boolean))
      );
      if (caseNumbers.length === 0) return;

      try {
        const resp = await apiFetch('/api/properties/sync-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ caseNumbers }),
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as { updates?: DealDeltaResult[] };
        if (Array.isArray(data.updates) && data.updates.length > 0) {
          callbackRef.current(data.updates);
        }
      } catch {
        // Offline or transient network error—keep local cached data safely
      }
    };

    void runDeltaCheck();
    const intervalId = window.setInterval(() => {
      void runDeltaCheck();
    }, 60_000);

    let eventSource: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource('/api/properties/stream');
        eventSource.addEventListener('sync_cycle', () => {
          void runDeltaCheck();
        });
      } catch {
        // Ignore SSE connection failures in offline mode
      }
    }

    return () => {
      window.clearInterval(intervalId);
      eventSource?.close();
    };
  }, [userEmail]);
}
