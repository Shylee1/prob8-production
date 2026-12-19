import type { GeoCenter } from '../../utils/geoLookup.ts';
import { US_MARKET_ANCHORS, findNearestMarketAnchor, matchMarketAnchor } from '../../utils/geoLookup.ts';
import { US_STATES } from '../../utils/usStates.ts';
import { resolveZipSync } from '../../utils/zipLookup.ts';

export interface GazetteerCountyEntry {
  state: string;
  stateName: string;
  county: string;
  city: string;
  zip: string;
  lat: number;
  lng: number;
  boundingBox: [number, number, number, number];
}

// 51 State/DC Statewide Bounding Boxes [southLat, northLat, westLng, eastLng]
export const STATE_BOUNDING_BOXES: Record<string, [number, number, number, number]> = {
  AL: [30.22, 35.01, -88.47, -84.89],
  AK: [51.21, 71.39, -179.15, -129.98],
  AZ: [31.33, 37.0, -114.81, -109.04],
  AR: [33.0, 36.5, -94.62, -89.64],
  CA: [32.53, 42.01, -124.41, -114.13],
  CO: [36.99, 41.0, -109.06, -102.04],
  CT: [40.98, 42.05, -73.73, -71.79],
  DE: [38.45, 39.84, -75.79, -75.05],
  DC: [38.79, 38.995, -77.12, -76.91],
  FL: [24.52, 31.0, -87.63, -80.03],
  GA: [30.36, 35.0, -85.61, -80.84],
  HI: [18.91, 22.24, -160.25, -154.81],
  ID: [41.99, 49.0, -117.24, -111.04],
  IL: [36.97, 42.51, -91.51, -87.49],
  IN: [37.77, 41.76, -88.1, -84.78],
  IA: [40.37, 43.5, -96.64, -90.14],
  KS: [36.99, 40.0, -102.05, -94.59],
  KY: [36.5, 39.15, -89.57, -81.96],
  LA: [28.93, 33.02, -94.04, -88.82],
  ME: [43.06, 47.46, -71.08, -66.95],
  MD: [37.91, 39.72, -79.49, -75.05],
  MA: [41.24, 42.89, -73.51, -69.93],
  MI: [41.7, 48.24, -90.42, -82.41],
  MN: [43.5, 49.38, -97.24, -89.49],
  MS: [30.17, 34.99, -91.65, -88.1],
  MO: [35.99, 40.61, -95.77, -89.1],
  MT: [44.36, 49.0, -116.05, -104.04],
  NE: [40.0, 43.0, -104.05, -95.31],
  NV: [35.0, 42.0, -120.01, -114.04],
  NH: [42.7, 45.31, -72.56, -70.61],
  NJ: [38.93, 41.36, -75.56, -73.89],
  NM: [31.33, 37.0, -109.05, -103.0],
  NY: [40.5, 45.01, -79.76, -71.86],
  NC: [33.84, 36.59, -84.32, -75.46],
  ND: [45.93, 49.0, -104.05, -96.55],
  OH: [38.4, 41.98, -84.82, -80.52],
  OK: [33.62, 37.0, -103.0, -94.43],
  OR: [41.99, 46.29, -124.57, -116.46],
  PA: [39.72, 42.27, -80.52, -74.69],
  RI: [41.15, 42.02, -71.86, -71.12],
  SC: [32.03, 35.22, -83.35, -78.54],
  SD: [42.48, 45.95, -104.06, -96.44],
  TN: [34.98, 36.68, -90.31, -81.65],
  TX: [25.84, 36.5, -106.65, -93.51],
  UT: [37.0, 42.0, -114.05, -109.04],
  VT: [42.73, 45.02, -73.44, -71.46],
  VA: [36.54, 39.47, -83.68, -75.24],
  WA: [45.54, 49.0, -124.76, -116.92],
  WV: [37.2, 40.64, -82.64, -77.72],
  WI: [42.49, 47.08, -92.89, -86.25],
  WY: [40.99, 45.01, -111.06, -104.05],
};

// Secondary US metro & high-volume county centroids supplementing US_MARKET_ANCHORS
const SUPPLEMENTAL_METRO_INDEX: Array<{
  city: string;
  state: string;
  county: string;
  zip: string;
  lat: number;
  lng: number;
}> = [
  { city: 'Los Angeles', state: 'CA', county: 'Los Angeles County', zip: '90012', lat: 34.0522, lng: -118.2437 },
  { city: 'San Francisco', state: 'CA', county: 'San Francisco County', zip: '94102', lat: 37.7749, lng: -122.4194 },
  { city: 'Sacramento', state: 'CA', county: 'Sacramento County', zip: '95814', lat: 38.5816, lng: -121.4944 },
  { city: 'San Jose', state: 'CA', county: 'Santa Clara County', zip: '95113', lat: 37.3382, lng: -121.8863 },
  { city: 'Houston', state: 'TX', county: 'Harris County', zip: '77002', lat: 29.7604, lng: -95.3698 },
  { city: 'Austin', state: 'TX', county: 'Travis County', zip: '78701', lat: 30.2672, lng: -97.7431 },
  { city: 'San Antonio', state: 'TX', county: 'Bexar County', zip: '78205', lat: 29.4241, lng: -98.4936 },
  { city: 'Fort Worth', state: 'TX', county: 'Tarrant County', zip: '76102', lat: 32.7555, lng: -97.3308 },
  { city: 'Tampa', state: 'FL', county: 'Hillsborough County', zip: '33602', lat: 27.9506, lng: -82.4572 },
  { city: 'Orlando', state: 'FL', county: 'Orange County', zip: '32801', lat: 28.5383, lng: -81.3792 },
  { city: 'Jacksonville', state: 'FL', county: 'Duval County', zip: '32202', lat: 30.3322, lng: -81.6557 },
  { city: 'Cleveland', state: 'OH', county: 'Cuyahoga County', zip: '44114', lat: 41.4993, lng: -81.6944 },
  { city: 'Cincinnati', state: 'OH', county: 'Hamilton County', zip: '45202', lat: 39.1031, lng: -84.512 },
  { city: 'Tulsa', state: 'OK', county: 'Tulsa County', zip: '74103', lat: 36.154, lng: -95.9928 },
  { city: 'Norman', state: 'OK', county: 'Cleveland County', zip: '73069', lat: 35.2226, lng: -97.4395 },
  { city: 'New York', state: 'NY', county: 'New York County', zip: '10001', lat: 40.7128, lng: -74.006 },
  { city: 'Brooklyn', state: 'NY', county: 'Kings County', zip: '11201', lat: 40.6782, lng: -73.9442 },
  { city: 'Rochester', state: 'NY', county: 'Monroe County', zip: '14614', lat: 43.1566, lng: -77.6088 },
  { city: 'Pittsburgh', state: 'PA', county: 'Allegheny County', zip: '15222', lat: 40.4406, lng: -79.9959 },
  { city: 'Raleigh', state: 'NC', county: 'Wake County', zip: '27601', lat: 35.7796, lng: -78.6382 },
  { city: 'Memphis', state: 'TN', county: 'Shelby County', zip: '38103', lat: 35.1495, lng: -90.049 },
  { city: 'Scottsdale', state: 'AZ', county: 'Maricopa County', zip: '85251', lat: 33.4942, lng: -111.9261 },
  { city: 'Tucson', state: 'AZ', county: 'Pima County', zip: '85701', lat: 32.2226, lng: -110.9747 },
  { city: 'Tacoma', state: 'WA', county: 'Pierce County', zip: '98402', lat: 47.2529, lng: -122.4443 },
  { city: 'Spokane', state: 'WA', county: 'Spokane County', zip: '99201', lat: 47.6588, lng: -117.426 },
  { city: 'St Louis', state: 'MO', county: 'St. Louis City', zip: '63101', lat: 38.627, lng: -90.1994 },
  { city: 'Grand Rapids', state: 'MI', county: 'Kent County', zip: '49503', lat: 42.9634, lng: -85.6681 },
  { city: 'Madison', state: 'WI', county: 'Dane County', zip: '53703', lat: 43.0731, lng: -89.4012 },
  { city: 'Norfolk', state: 'VA', county: 'Norfolk City', zip: '23510', lat: 36.8508, lng: -76.2859 },
  { city: 'Reno', state: 'NV', county: 'Washoe County', zip: '89501', lat: 39.5296, lng: -119.8138 },
];

export const SPATIAL_GAZETTEER_COUNTIES: GazetteerCountyEntry[] = (() => {
  const byKey = new Map<string, GazetteerCountyEntry>();
  for (const a of US_MARKET_ANCHORS) {
    const stateBox = STATE_BOUNDING_BOXES[a.state] || [a.lat - 1.5, a.lat + 1.5, a.lng - 1.5, a.lng + 1.5];
    byKey.set(`${a.state}:${a.city.toLowerCase()}`, {
      state: a.state,
      stateName: a.stateName,
      county: a.county,
      city: a.city,
      zip: a.zip,
      lat: a.lat,
      lng: a.lng,
      boundingBox: [a.lat - 0.35, a.lat + 0.35, a.lng - 0.45, a.lng + 0.45],
    });
    if (!STATE_BOUNDING_BOXES[a.state]) {
      STATE_BOUNDING_BOXES[a.state] = stateBox;
    }
  }
  for (const m of SUPPLEMENTAL_METRO_INDEX) {
    const stateObj = US_STATES.find((s) => s.code === m.state);
    byKey.set(`${m.state}:${m.city.toLowerCase()}`, {
      state: m.state,
      stateName: stateObj?.name || m.state,
      county: m.county,
      city: m.city,
      zip: m.zip,
      lat: m.lat,
      lng: m.lng,
      boundingBox: [m.lat - 0.25, m.lat + 0.25, m.lng - 0.32, m.lng + 0.32],
    });
  }
  return Array.from(byKey.values());
})();

export interface OfflineZipResult {
  zip: string;
  city: string;
  state: string;
  stateName: string;
  county: string;
  lat: number;
  lng: number;
  source: 'spatial_gazetteer_exact' | 'spatial_gazetteer_scf';
}

export function lookupZipOffline(rawZip: string): OfflineZipResult | null {
  const zip = String(rawZip || '').replace(/\D/g, '').slice(0, 5);
  if (zip.length !== 5) return null;

  const exactEntry = SPATIAL_GAZETTEER_COUNTIES.find((c) => c.zip === zip);
  if (exactEntry) {
    return {
      zip,
      city: exactEntry.city,
      state: exactEntry.state,
      stateName: exactEntry.stateName,
      county: exactEntry.county,
      lat: exactEntry.lat,
      lng: exactEntry.lng,
      source: 'spatial_gazetteer_exact',
    };
  }

  const zipSync = resolveZipSync(zip);
  if (zipSync) {
    const stateAnchor = US_MARKET_ANCHORS.find((a) => a.state === zipSync.state);
    const scfOffset = ((Number(zip.slice(3)) || 10) - 50) * 0.004;
    return {
      zip,
      city: zipSync.city,
      state: zipSync.state,
      stateName: stateAnchor?.stateName || zipSync.state,
      county: zipSync.county || stateAnchor?.county || `${zipSync.city} County`,
      lat: Number(((stateAnchor?.lat ?? 39.8283) + scfOffset).toFixed(5)),
      lng: Number(((stateAnchor?.lng ?? -98.5795) - scfOffset).toFixed(5)),
      source: zipSync.source === 'exact' ? 'spatial_gazetteer_exact' : 'spatial_gazetteer_scf',
    };
  }

  return null;
}

export function autocompleteUsLocations(query: string): Array<{ label: string; query: string }> {
  const q = (query || '').trim();
  if (q.length < 2) return [];
  const lower = q.toLowerCase();
  const suggestions: Array<{ label: string; query: string }> = [];
  const seen = new Set<string>();
  const pushUnique = (label: string, targetQuery: string) => {
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      suggestions.push({ label, query: targetQuery });
    }
  };

  const digits = q.replace(/\D/g, '');
  if (digits.length === 5) {
    const zipInfo = lookupZipOffline(digits);
    if (zipInfo) {
      pushUnique(`${zipInfo.city}, ${zipInfo.state} ${zipInfo.zip} (${zipInfo.county})`, zipInfo.zip);
    }
  }

  for (const state of US_STATES) {
    if (state.name.toLowerCase().startsWith(lower) || state.code.toLowerCase() === lower) {
      pushUnique(`${state.name}, United States (Statewide)`, `${state.name}, United States`);
    }
  }

  for (const entry of SPATIAL_GAZETTEER_COUNTIES) {
    if (
      entry.city.toLowerCase().includes(lower) ||
      entry.county.toLowerCase().includes(lower) ||
      entry.stateName.toLowerCase().includes(lower) ||
      entry.state.toLowerCase() === lower ||
      entry.zip.startsWith(q)
    ) {
      pushUnique(`${entry.city}, ${entry.state} (${entry.county} · ${entry.zip})`, `${entry.city}, ${entry.state}`);
    }
    if (suggestions.length >= 8) break;
  }

  return suggestions.slice(0, 6);
}

export function resolveUsLocationOffline(query?: string, lat?: number, lng?: number): GeoCenter {
  const cleanQuery = (query || '').trim();

  if (cleanQuery) {
    // 1. Exact 5-digit ZIP check
    const zipDigits = cleanQuery.match(/\b(\d{5})\b/)?.[1];
    if (zipDigits) {
      const zipMatch = lookupZipOffline(zipDigits);
      if (zipMatch) {
        return {
          city: zipMatch.city,
          state: zipMatch.state,
          stateName: zipMatch.stateName,
          county: zipMatch.county,
          zip: zipMatch.zip,
          lat: zipMatch.lat,
          lng: zipMatch.lng,
          countyActiveCount: 0,
          zoomLevel: 12,
          boundingBox: [zipMatch.lat - 0.14, zipMatch.lat + 0.14, zipMatch.lng - 0.18, zipMatch.lng + 0.18],
        };
      }
    }

    // 2. Match full state query explicitly
    const lower = cleanQuery.toLowerCase();
    const matchedMetro = SPATIAL_GAZETTEER_COUNTIES.find(
      (c) =>
        lower.includes(c.city.toLowerCase()) &&
        (!lower.includes(',') || lower.includes(c.state.toLowerCase()) || lower.includes(c.stateName.toLowerCase()))
    );
    if (matchedMetro && !US_STATES.some((s) => s.name.toLowerCase() === lower)) {
      return {
        city: matchedMetro.city,
        state: matchedMetro.state,
        stateName: matchedMetro.stateName,
        county: matchedMetro.county,
        zip: matchedMetro.zip,
        lat: matchedMetro.lat,
        lng: matchedMetro.lng,
        countyActiveCount: 0,
        zoomLevel: 11,
        boundingBox: matchedMetro.boundingBox,
      };
    }

    // 3. County name lookup
    const countyMatch = SPATIAL_GAZETTEER_COUNTIES.find((c) =>
      lower.includes(c.county.replace(/\s+county$/i, '').toLowerCase())
    );
    if (countyMatch && lower.includes('county')) {
      return {
        city: countyMatch.city,
        state: countyMatch.state,
        stateName: countyMatch.stateName,
        county: countyMatch.county,
        zip: countyMatch.zip,
        lat: countyMatch.lat,
        lng: countyMatch.lng,
        countyActiveCount: 0,
        zoomLevel: 10,
        boundingBox: countyMatch.boundingBox,
      };
    }

    // 4. Whole-word boundary-safe market & state anchor lookup
    const anchorHint = matchMarketAnchor(cleanQuery);
    if (anchorHint) {
      const box = STATE_BOUNDING_BOXES[anchorHint.state];
      return {
        ...anchorHint,
        boundingBox: anchorHint.zoomLevel === 7 && box ? box : anchorHint.boundingBox,
      };
    }
  }

  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    const nearest = findNearestMarketAnchor(lat, lng);
    return {
      ...nearest,
      lat,
      lng,
      zoomLevel: 11,
      boundingBox: [lat - 0.18, lat + 0.18, lng - 0.22, lng + 0.22],
    };
  }

  const defaultAnchor = US_MARKET_ANCHORS[0];
  return {
    ...defaultAnchor,
    boundingBox: STATE_BOUNDING_BOXES[defaultAnchor.state],
  };
}
