export interface GeoCenter {
  city: string;
  state: string;
  stateName: string;
  county: string;
  zip: string;
  lat: number;
  lng: number;
  countyActiveCount: number;
  zoomLevel?: number;
  boundingBox?: [number, number, number, number]; // [southLat, northLat, westLng, eastLng]
}

export interface MarketAnchor extends GeoCenter {
  keywords: string[];
}

// Complete 50 US States + District of Columbia Anchors
export const US_MARKET_ANCHORS: MarketAnchor[] = [
  { city: 'Columbus', state: 'OH', stateName: 'Ohio', county: 'Franklin County', zip: '43206', lat: 39.94982, lng: -82.99015, countyActiveCount: 0, keywords: ['columbus', 'ohio', 'franklin'] },
  { city: 'Phoenix', state: 'AZ', stateName: 'Arizona', county: 'Maricopa County', zip: '85016', lat: 33.5091, lng: -112.0362, countyActiveCount: 0, keywords: ['phoenix', 'arizona', 'maricopa', 'scottsdale'] },
  { city: 'Miami', state: 'FL', stateName: 'Florida', county: 'Miami-Dade County', zip: '33133', lat: 25.7364, lng: -80.2391, countyActiveCount: 0, keywords: ['miami', 'florida', 'dade', 'tampa', 'orlando'] },
  { city: 'Atlanta', state: 'GA', stateName: 'Georgia', county: 'Fulton County', zip: '30306', lat: 33.7792, lng: -84.3561, countyActiveCount: 0, keywords: ['atlanta', 'georgia', 'fulton'] },
  { city: 'Seattle', state: 'WA', stateName: 'Washington', county: 'King County', zip: '98103', lat: 47.6691, lng: -122.3422, countyActiveCount: 0, keywords: ['seattle', 'washington', 'king county', 'tacoma', 'spokane'] },
  { city: 'Denver', state: 'CO', stateName: 'Colorado', county: 'Denver County', zip: '80206', lat: 39.7311, lng: -104.9592, countyActiveCount: 0, keywords: ['denver', 'colorado'] },
  { city: 'Chicago', state: 'IL', stateName: 'Illinois', county: 'Cook County', zip: '60618', lat: 41.9462, lng: -87.7031, countyActiveCount: 0, keywords: ['chicago', 'illinois', 'cook county'] },
  { city: 'Charlotte', state: 'NC', stateName: 'North Carolina', county: 'Mecklenburg County', zip: '28205', lat: 35.2194, lng: -80.8031, countyActiveCount: 0, keywords: ['charlotte', 'north carolina', 'mecklenburg', 'raleigh'] },
  { city: 'Nashville', state: 'TN', stateName: 'Tennessee', county: 'Davidson County', zip: '37206', lat: 36.1782, lng: -86.7491, countyActiveCount: 0, keywords: ['nashville', 'tennessee', 'davidson', 'memphis'] },
  { city: 'Philadelphia', state: 'PA', stateName: 'Pennsylvania', county: 'Philadelphia County', zip: '19147', lat: 39.9362, lng: -75.1541, countyActiveCount: 0, keywords: ['philadelphia', 'pennsylvania', 'pittsburgh'] },
  { city: 'San Diego', state: 'CA', stateName: 'California', county: 'San Diego County', zip: '92104', lat: 32.7422, lng: -117.1292, countyActiveCount: 0, keywords: ['san diego', 'california', 'los angeles', 'san francisco', 'sacramento'] },
  { city: 'Minneapolis', state: 'MN', stateName: 'Minnesota', county: 'Hennepin County', zip: '55408', lat: 44.9482, lng: -93.2881, countyActiveCount: 0, keywords: ['minneapolis', 'minnesota', 'hennepin', 'st paul'] },
  { city: 'Dallas', state: 'TX', stateName: 'Texas', county: 'Dallas County', zip: '75214', lat: 32.8154, lng: -96.7478, countyActiveCount: 0, keywords: ['dallas', 'texas', 'austin', 'houston', 'san antonio'] },
  { city: 'Detroit', state: 'MI', stateName: 'Michigan', county: 'Wayne County', zip: '48207', lat: 42.3452, lng: -83.0185, countyActiveCount: 0, keywords: ['detroit', 'michigan', 'wayne county', 'grand rapids'] },
  { city: 'Indianapolis', state: 'IN', stateName: 'Indiana', county: 'Marion County', zip: '46202', lat: 39.7845, lng: -86.1462, countyActiveCount: 0, keywords: ['indianapolis', 'indiana', 'marion county'] },
  { city: 'Kansas City', state: 'MO', stateName: 'Missouri', county: 'Jackson County', zip: '64111', lat: 39.0641, lng: -94.5974, countyActiveCount: 0, keywords: ['kansas city', 'missouri', 'st louis', 'jackson county'] },
  { city: 'Las Vegas', state: 'NV', stateName: 'Nevada', county: 'Clark County', zip: '89104', lat: 36.1512, lng: -115.1211, countyActiveCount: 0, keywords: ['las vegas', 'nevada', 'clark county', 'reno'] },
  { city: 'Salt Lake City', state: 'UT', stateName: 'Utah', county: 'Salt Lake County', zip: '84105', lat: 40.7425, lng: -111.8685, countyActiveCount: 0, keywords: ['salt lake', 'utah'] },
  { city: 'Richmond', state: 'VA', stateName: 'Virginia', county: 'Richmond City', zip: '23220', lat: 37.5521, lng: -77.4651, countyActiveCount: 0, keywords: ['richmond', 'virginia', 'virginia beach', 'norfolk'] },
  { city: 'Portland', state: 'OR', stateName: 'Oregon', county: 'Multnomah County', zip: '97214', lat: 45.5158, lng: -122.6345, countyActiveCount: 0, keywords: ['portland', 'oregon', 'multnomah', 'salem'] },
  { city: 'Milwaukee', state: 'WI', stateName: 'Wisconsin', county: 'Milwaukee County', zip: '53211', lat: 43.0688, lng: -87.8871, countyActiveCount: 0, keywords: ['milwaukee', 'wisconsin', 'madison'] },
  { city: 'Boston', state: 'MA', stateName: 'Massachusetts', county: 'Suffolk County', zip: '02127', lat: 42.3358, lng: -71.0442, countyActiveCount: 0, keywords: ['boston', 'massachusetts', 'suffolk county', 'worcester'] },
  { city: 'Buffalo', state: 'NY', stateName: 'New York', county: 'Erie County', zip: '14216', lat: 42.9445, lng: -78.8672, countyActiveCount: 0, keywords: ['new york', 'buffalo', 'erie county', 'brooklyn', 'manhattan', 'rochester'] },
  { city: 'New Orleans', state: 'LA', stateName: 'Louisiana', county: 'Orleans Parish', zip: '70119', lat: 29.9752, lng: -90.0884, countyActiveCount: 0, keywords: ['new orleans', 'louisiana', 'orleans parish', 'baton rouge'] },
  { city: 'Birmingham', state: 'AL', stateName: 'Alabama', county: 'Jefferson County', zip: '35203', lat: 33.5207, lng: -86.8025, countyActiveCount: 0, keywords: ['birmingham', 'alabama', 'huntsville', 'montgomery'] },
  { city: 'Anchorage', state: 'AK', stateName: 'Alaska', county: 'Anchorage Borough', zip: '99501', lat: 61.2181, lng: -149.9003, countyActiveCount: 0, keywords: ['anchorage', 'alaska', 'fairbanks'] },
  { city: 'Little Rock', state: 'AR', stateName: 'Arkansas', county: 'Pulaski County', zip: '72201', lat: 34.7465, lng: -92.2896, countyActiveCount: 0, keywords: ['little rock', 'arkansas', 'pulaski county'] },
  { city: 'Hartford', state: 'CT', stateName: 'Connecticut', county: 'Hartford County', zip: '06103', lat: 41.7658, lng: -72.6734, countyActiveCount: 0, keywords: ['hartford', 'connecticut', 'new haven', 'stamford'] },
  { city: 'Wilmington', state: 'DE', stateName: 'Delaware', county: 'New Castle County', zip: '19801', lat: 39.7447, lng: -75.5484, countyActiveCount: 0, keywords: ['wilmington', 'delaware', 'new castle'] },
  { city: 'Washington', state: 'DC', stateName: 'District of Columbia', county: 'District of Columbia', zip: '20001', lat: 38.9072, lng: -77.0369, countyActiveCount: 0, keywords: ['washington dc', 'district of columbia'] },
  { city: 'Honolulu', state: 'HI', stateName: 'Hawaii', county: 'Honolulu County', zip: '96813', lat: 21.3069, lng: -157.8583, countyActiveCount: 0, keywords: ['honolulu', 'hawaii', 'oahu', 'maui'] },
  { city: 'Boise', state: 'ID', stateName: 'Idaho', county: 'Ada County', zip: '83702', lat: 43.615, lng: -116.2023, countyActiveCount: 0, keywords: ['boise', 'idaho', 'ada county'] },
  { city: 'Des Moines', state: 'IA', stateName: 'Iowa', county: 'Polk County', zip: '50309', lat: 41.5868, lng: -93.625, countyActiveCount: 0, keywords: ['des moines', 'iowa', 'polk county'] },
  { city: 'Wichita', state: 'KS', stateName: 'Kansas', county: 'Sedgwick County', zip: '67202', lat: 37.6872, lng: -97.3301, countyActiveCount: 0, keywords: ['wichita', 'kansas', 'sedgwick county', 'topeka'] },
  { city: 'Louisville', state: 'KY', stateName: 'Kentucky', county: 'Jefferson County', zip: '40202', lat: 38.2527, lng: -85.7585, countyActiveCount: 0, keywords: ['louisville', 'kentucky', 'lexington'] },
  { city: 'Portland', state: 'ME', stateName: 'Maine', county: 'Cumberland County', zip: '04101', lat: 43.6591, lng: -70.2568, countyActiveCount: 0, keywords: ['maine', 'cumberland county', 'bangor'] },
  { city: 'Baltimore', state: 'MD', stateName: 'Maryland', county: 'Baltimore City', zip: '21201', lat: 39.2904, lng: -76.6122, countyActiveCount: 0, keywords: ['baltimore', 'maryland', 'annapolis'] },
  { city: 'Jackson', state: 'MS', stateName: 'Mississippi', county: 'Hinds County', zip: '39201', lat: 32.2988, lng: -90.1848, countyActiveCount: 0, keywords: ['mississippi', 'hinds county', 'jackson ms'] },
  { city: 'Billings', state: 'MT', stateName: 'Montana', county: 'Yellowstone County', zip: '59101', lat: 45.7833, lng: -108.5007, countyActiveCount: 0, keywords: ['billings', 'montana', 'bozeman', 'missoula'] },
  { city: 'Omaha', state: 'NE', stateName: 'Nebraska', county: 'Douglas County', zip: '68102', lat: 41.2565, lng: -95.9345, countyActiveCount: 0, keywords: ['omaha', 'nebraska', 'lincoln ne', 'douglas county'] },
  { city: 'Manchester', state: 'NH', stateName: 'New Hampshire', county: 'Hillsborough County', zip: '03101', lat: 42.9956, lng: -71.4548, countyActiveCount: 0, keywords: ['manchester', 'new hampshire', 'concord nh'] },
  { city: 'Newark', state: 'NJ', stateName: 'New Jersey', county: 'Essex County', zip: '07102', lat: 40.7357, lng: -74.1724, countyActiveCount: 0, keywords: ['newark', 'new jersey', 'jersey city', 'essex county'] },
  { city: 'Albuquerque', state: 'NM', stateName: 'New Mexico', county: 'Bernalillo County', zip: '87102', lat: 35.0844, lng: -106.6504, countyActiveCount: 0, keywords: ['albuquerque', 'new mexico', 'santa fe', 'bernalillo'] },
  { city: 'Fargo', state: 'ND', stateName: 'North Dakota', county: 'Cass County', zip: '58102', lat: 46.8772, lng: -96.7898, countyActiveCount: 0, keywords: ['fargo', 'north dakota', 'bismarck'] },
  { city: 'Oklahoma City', state: 'OK', stateName: 'Oklahoma', county: 'Oklahoma County', zip: '73102', lat: 35.4676, lng: -97.5164, countyActiveCount: 0, keywords: ['oklahoma', 'oklahoma city', 'tulsa', 'norman', 'edmond'] },
  { city: 'Providence', state: 'RI', stateName: 'Rhode Island', county: 'Providence County', zip: '02903', lat: 41.824, lng: -71.4128, countyActiveCount: 0, keywords: ['providence', 'rhode island'] },
  { city: 'Charleston', state: 'SC', stateName: 'South Carolina', county: 'Charleston County', zip: '29401', lat: 32.7765, lng: -79.9311, countyActiveCount: 0, keywords: ['charleston sc', 'south carolina', 'columbia sc', 'greenville sc'] },
  { city: 'Sioux Falls', state: 'SD', stateName: 'South Dakota', county: 'Minnehaha County', zip: '57104', lat: 43.546, lng: -96.7313, countyActiveCount: 0, keywords: ['sioux falls', 'south dakota', 'rapid city'] },
  { city: 'Burlington', state: 'VT', stateName: 'Vermont', county: 'Chittenden County', zip: '05401', lat: 44.4759, lng: -73.2121, countyActiveCount: 0, keywords: ['burlington', 'vermont', 'montpelier'] },
  { city: 'Charleston', state: 'WV', stateName: 'West Virginia', county: 'Kanawha County', zip: '25301', lat: 38.3498, lng: -81.6326, countyActiveCount: 0, keywords: ['west virginia', 'kanawha', 'charleston wv', 'morgantown'] },
  { city: 'Cheyenne', state: 'WY', stateName: 'Wyoming', county: 'Laramie County', zip: '82001', lat: 41.14, lng: -104.8202, countyActiveCount: 0, keywords: ['cheyenne', 'wyoming', 'casper'] },
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWholePhrase(haystack: string, phrase: string): boolean {
  const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(phrase.toLowerCase())}([^a-z0-9]|$)`, 'i');
  return re.test(haystack);
}

/**
 * Matches a US city, state name, or whole-word 2-letter state code without false substring collisions
 * (e.g., "Oklahoma" must NEVER match Boston/"MA", "Alabama" must NEVER match "MA").
 */
export function matchMarketAnchor(query?: string): MarketAnchor | null {
  const clean = (query || '').trim().toLowerCase();
  if (!clean) return null;

  // 1. Exact state name or whole-word multi-letter keyword match (longest phrases first so "west virginia" beats "virginia")
  const keywordMatches: Array<{ anchor: MarketAnchor; weight: number }> = [];
  for (const anchor of US_MARKET_ANCHORS) {
    if (hasWholePhrase(clean, anchor.city)) {
      keywordMatches.push({ anchor, weight: 100 + anchor.city.length });
    }
    if (hasWholePhrase(clean, anchor.stateName)) {
      keywordMatches.push({ anchor, weight: 90 + anchor.stateName.length });
    }
    for (const kw of anchor.keywords) {
      if (hasWholePhrase(clean, kw)) {
        keywordMatches.push({ anchor, weight: 80 + kw.length });
      }
    }
  }
  if (keywordMatches.length > 0) {
    keywordMatches.sort((a, b) => b.weight - a.weight);
    const chosen = keywordMatches[0].anchor;
    const isPureState =
      hasWholePhrase(clean, chosen.stateName) &&
      !hasWholePhrase(clean, chosen.city) &&
      (clean === chosen.stateName.toLowerCase() ||
        clean.includes(`${chosen.stateName.toLowerCase()}, united states`) ||
        clean.includes(`${chosen.stateName.toLowerCase()}, usa`));
    return {
      ...chosen,
      zoomLevel: isPureState ? 7 : 11,
    };
  }

  // 2. Exact whole-word 2-letter state abbreviation (e.g. "OK", "Tulsa, OK", "MA")
  for (const anchor of US_MARKET_ANCHORS) {
    if (hasWholePhrase(clean, anchor.state)) {
      const isPureAbbr = clean === anchor.state.toLowerCase();
      return {
        ...anchor,
        zoomLevel: isPureAbbr ? 7 : 11,
      };
    }
  }

  // 3. 5-digit ZIP prefix match
  const digits = clean.replace(/\D/g, '');
  if (digits.length >= 3) {
    const scf = digits.slice(0, 3);
    const zipMatch = US_MARKET_ANCHORS.find((a) => a.zip.startsWith(scf));
    if (zipMatch) {
      return { ...zipMatch, zoomLevel: 12 };
    }
  }

  return null;
}

export function findNearestMarketAnchor(lat: number, lng: number): MarketAnchor {
  let best = US_MARKET_ANCHORS[0];
  let bestDist = Infinity;
  for (const a of US_MARKET_ANCHORS) {
    const d = Math.hypot(a.lat - lat, a.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = a;
    }
  }
  return best;
}
