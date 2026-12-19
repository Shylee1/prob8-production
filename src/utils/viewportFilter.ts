import type { PropertyRecord, SubscriptionTier } from '../types';

export interface MapViewportBounds {
  north: number;
  south: number;
  east: number;
  west: number;
  zoom: number;
}

/**
 * Synchronizes both Map Pins and the Discover Results List to whatever lies inside
 * the current visible map viewport. When zoomed all the way out to national overview (zoom <= 4.2),
 * all matching nationwide properties remain populated.
 */
export function filterPropertiesByViewport(
  properties: PropertyRecord[],
  bounds: MapViewportBounds | null | undefined
): PropertyRecord[] {
  if (!bounds || bounds.zoom <= 4.2) {
    return properties;
  }
  const { north, south, east, west } = bounds;
  if (
    !Number.isFinite(north) ||
    !Number.isFinite(south) ||
    !Number.isFinite(east) ||
    !Number.isFinite(west)
  ) {
    return properties;
  }

  return properties.filter((p) => {
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return false;
    const inLat = p.lat <= north && p.lat >= south;
    const inLng = east >= west ? p.lng <= east && p.lng >= west : p.lng >= west || p.lng <= east;
    return inLat && inLng;
  });
}

/**
 * Computes persistent top-header count bubbles:
 * 1) Total nationwide probate parcels indexed
 * 2) Parcels available to the current user's subscription tier (e.g., 10/county Free Tier cap vs 100% Pro/VIP)
 */
export function computeTierAvailabilityCounts(
  properties: PropertyRecord[],
  nationwideTotal: number,
  tier: SubscriptionTier,
  perCountyFreeCap = 10,
  totalCountiesCovered = 3143
): { totalNationwide: number; availableToUser: number } {
  const safeTotal = Math.max(properties.length, nationwideTotal);
  if (tier === 'pro' || tier === 'vip_lifetime') {
    return {
      totalNationwide: safeTotal,
      availableToUser: safeTotal,
    };
  }

  const countsByCounty = new Map<string, number>();
  let unlocked = 0;
  const safeCap = Math.max(1, perCountyFreeCap);
  for (const prop of properties) {
    const key = `${(prop.county || 'county').toLowerCase()}|${(prop.state || 'us').toLowerCase()}`;
    const c = countsByCounty.get(key) ?? 0;
    if (c < safeCap) {
      countsByCounty.set(key, c + 1);
      unlocked += 1;
    }
  }
  const availableToUser =
    safeTotal > properties.length && safeTotal >= totalCountiesCovered
      ? Math.min(safeTotal, totalCountiesCovered * safeCap)
      : unlocked;

  return {
    totalNationwide: safeTotal,
    availableToUser,
  };
}
