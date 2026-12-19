import { apiFetch } from './dataService';
import type {
  BuyBox,
  BuyBoxFilters,
  FieldRouteStop,
  PromoCode,
  PropertyRecord,
  SubscriptionTier,
} from '../types';
import type { UnderwritingInputs, UnderwritingResult } from '../utils/underwriting';
import type { MotivationScoreBreakdown } from '../utils/motivationScore';

/**
 * Thin-Client BFF Engine Client (§2.5).
 * Delegates proprietary calculations exclusively to authenticated /api/engine/* routes.
 */
export async function computeUnderwritingRemote(inputs: UnderwritingInputs): Promise<UnderwritingResult | null> {
  const resp = await apiFetch('/api/engine/underwriting', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inputs }),
  });
  if (!resp.ok) return null;
  const data = (await resp.json()) as { result?: UnderwritingResult };
  return data.result ?? null;
}

export async function computeMotivationScoreRemote(
  property: PropertyRecord
): Promise<MotivationScoreBreakdown | null> {
  const resp = await apiFetch('/api/engine/motivation-score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ property }),
  });
  if (!resp.ok) return null;
  const data = (await resp.json()) as { result?: MotivationScoreBreakdown };
  return data.result ?? null;
}

export async function computeMotivationScoresBatchRemote(
  properties: PropertyRecord[]
): Promise<Record<string, MotivationScoreBreakdown>> {
  const resp = await apiFetch('/api/engine/motivation-score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ properties }),
  });
  if (!resp.ok) return {};
  const data = (await resp.json()) as { scores?: Record<string, MotivationScoreBreakdown> };
  return data.scores ?? {};
}

export async function matchBuyBoxesRemote(
  property: PropertyRecord,
  buyBoxes: BuyBox[]
): Promise<BuyBox[]> {
  const resp = await apiFetch('/api/engine/buy-box-match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ property, buyBoxes }),
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as { matchingBoxes?: BuyBox[] };
  return data.matchingBoxes ?? [];
}

export async function filterByBuyBoxRemote(
  properties: PropertyRecord[],
  filters: BuyBoxFilters
): Promise<string[]> {
  const resp = await apiFetch('/api/engine/buy-box-match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ properties, filters }),
  });
  if (!resp.ok) return [];
  const data = (await resp.json()) as { matchedIds?: string[] };
  return data.matchedIds ?? [];
}

export async function optimizeRouteRemote(
  stops: FieldRouteStop[],
  startCoords?: { lat: number; lng: number }
): Promise<{ ordered: FieldRouteStop[]; totalDistanceMiles: number } | null> {
  const resp = await apiFetch('/api/engine/route-optimize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stops, startCoords }),
  });
  if (!resp.ok) return null;
  const data = (await resp.json()) as { ordered?: FieldRouteStop[]; totalDistanceMiles?: number };
  if (!data.ordered) return null;
  return { ordered: data.ordered, totalDistanceMiles: data.totalDistanceMiles ?? 0 };
}

export async function fetchLoiTemplateRemote(input: {
  property: PropertyRecord;
  offerPrice: number;
  earnestMoney?: number;
  closingDays: number;
}): Promise<string | null> {
  const resp = await apiFetch('/api/engine/loi-template', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!resp.ok) return null;
  const data = (await resp.json()) as { template?: string };
  return data.template ?? null;
}

export async function fetchCheckoutTotalsRemote(params: {
  plan: Exclude<SubscriptionTier, 'free'>;
  processor?: string;
  discountPct?: number;
  isTrial?: boolean;
}) {
  const resp = await apiFetch('/api/engine/payout-calc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'checkout', ...params }),
  });
  if (!resp.ok) return null;
  return (await resp.json()) as {
    totals?: {
      grossUsd: number;
      feeUsd: number;
      netUsd: number;
    };
  };
}

export async function fetchCountyResourcesRemote<T = Record<string, unknown>>(
  property: PropertyRecord
): Promise<T | null> {
  const resp = await apiFetch('/api/engine/county-resources', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ property }),
  });
  if (!resp.ok) return null;
  const data = (await resp.json()) as { resources?: T };
  return data.resources ?? null;
}

