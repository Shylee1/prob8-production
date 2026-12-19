import type { CourtClerkNote, PipelineDeal, PropertyRecord } from '../types';

export interface DevicePropertySyncUpdate {
  caseNumber: string;
  status: 'active' | 'no_longer_available' | 'reentered_probate';
  docketStage?: string;
  clerkNote?: CourtClerkNote;
  updatedAt?: string;
}

export interface ReconciledSyncResult {
  deals: PipelineDeal[];
  changedCount: number;
  unavailableCaseNumbers: string[];
  reenteredDeals: PipelineDeal[];
  newClerkNotesCount: number;
}

const DB_NAME = 'prob8_offline_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'device_properties';
const FALLBACK_KEY_PREFIX = 'prob8_device_vault_';

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'storageKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePropertiesToDeviceVault(
  userEmail: string,
  deals: PipelineDeal[]
): Promise<void> {
  if (!userEmail) return;
  const normalizedEmail = userEmail.trim().toLowerCase();
  const payload = deals.map((d) => ({
    storageKey: `${normalizedEmail}::${d.propertyId}`,
    userEmail: normalizedEmail,
    propertyId: d.propertyId,
    caseNumber: d.property.probateCaseNumber,
    updatedAt: d.updatedAt,
    property: d.property,
  }));

  const db = await openVaultDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const item of payload) {
          store.put(item);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    db.close();
    return;
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `${FALLBACK_KEY_PREFIX}${normalizedEmail}`,
        JSON.stringify(payload.map((p) => p.property))
      );
    } catch {
      // ignore quota errors
    }
  }
}

export async function loadPropertiesFromDeviceVault(userEmail: string): Promise<PropertyRecord[]> {
  if (!userEmail) return [];
  const normalizedEmail = userEmail.trim().toLowerCase();
  const db = await openVaultDb();
  if (db) {
    const items = await new Promise<PropertyRecord[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => {
          const rows = Array.isArray(req.result) ? req.result : [];
          resolve(
            rows
              .filter((r: { userEmail?: string }) => r.userEmail === normalizedEmail)
              .map((r: { property: PropertyRecord }) => r.property)
          );
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    db.close();
    return items;
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${FALLBACK_KEY_PREFIX}${normalizedEmail}`);
      return raw ? (JSON.parse(raw) as PropertyRecord[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Pure deterministic diff reconciler used by both the live SSE push hook
 * and background /api/properties/sync-check polling.
 * - Flags removed deals with NO LONGER AVAILABLE while preserving user notes/underwriting.
 * - Merges new clerk docket notes cleanly without duplicating note IDs.
 * - Detects archived deals that re-enter probate so the UI pops a live re-entry notification.
 */
export function reconcileDevicePipelineSync(
  deals: PipelineDeal[],
  updates: DevicePropertySyncUpdate[]
): ReconciledSyncResult {
  if (!updates.length || !deals.length) {
    return {
      deals,
      changedCount: 0,
      unavailableCaseNumbers: [],
      reenteredDeals: [],
      newClerkNotesCount: 0,
    };
  }

  const updateMap = new Map<string, DevicePropertySyncUpdate>();
  for (const upd of updates) {
    if (upd.caseNumber) {
      updateMap.set(upd.caseNumber, upd);
    }
  }

  let changedCount = 0;
  let newClerkNotesCount = 0;
  const unavailableCaseNumbers: string[] = [];
  const reenteredDeals: PipelineDeal[] = [];

  const nextDeals = deals.map((deal) => {
    const match = updateMap.get(deal.property.probateCaseNumber);
    if (!match) return deal;

    let touched = false;
    const now = match.updatedAt || new Date().toISOString();
    let nextDeal: PipelineDeal = { ...deal };
    let nextProperty: PropertyRecord = { ...deal.property };

    // Merge incoming court clerk note if not already stored
    if (match.clerkNote) {
      const existingNotes = Array.isArray(nextProperty.courtClerkNotes)
        ? nextProperty.courtClerkNotes
        : [];
      if (!existingNotes.some((n) => n.id === match.clerkNote!.id)) {
        nextProperty = {
          ...nextProperty,
          courtClerkNotes: [match.clerkNote, ...existingNotes],
          lastSyncedAt: match.updatedAt || match.clerkNote.date || now,
        };
        newClerkNotesCount++;
        touched = true;
      }
    }

    if (match.status === 'no_longer_available' && !nextDeal.isNoLongerAvailable) {
      nextProperty = { ...nextProperty, status: 'no_longer_available' };
      nextDeal = {
        ...nextDeal,
        isNoLongerAvailable: true,
        unavailableReason:
          match.docketStage ||
          'Removed from active courthouse probate inventory (Sold, Settled, or Dismissed)',
        unavailableDetectedAt: now,
      };
      unavailableCaseNumbers.push(deal.property.probateCaseNumber);
      touched = true;
    } else if (match.status === 'reentered_probate') {
      const wasUnavailableOrArchived =
        Boolean(nextDeal.isNoLongerAvailable) || Boolean(nextDeal.isArchived);
      nextProperty = { ...nextProperty, status: 'active' };
      nextDeal = {
        ...nextDeal,
        isNoLongerAvailable: false,
        unavailableReason: undefined,
        isArchived: false,
        reenteredProbateAt: now,
      };
      if (wasUnavailableOrArchived) {
        reenteredDeals.push({ ...nextDeal, property: nextProperty, updatedAt: now });
      }
      touched = true;
    }

    if (!touched) return deal;
    changedCount++;
    return {
      ...nextDeal,
      property: nextProperty,
      updatedAt: now,
    };
  });

  return {
    deals: nextDeals,
    changedCount,
    unavailableCaseNumbers,
    reenteredDeals,
    newClerkNotesCount,
  };
}
