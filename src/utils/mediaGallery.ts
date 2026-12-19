export interface MediaGalleryResolution {
  mode: 'photos' | 'satellite_fallback';
  selectedSource: 'zillow' | 'redfin' | 'satellite';
  photos: string[];
  zillowRealCount: number;
  redfinRealCount: number;
  reason: string;
}

const GENERIC_PLACEHOLDER_PATTERNS = [
  /maps\.googleapis\.com/i,
  /streetviewpixels/i,
  /staticmap/i,
  /no[_-]?photo/i,
  /placeholder/i,
  /default[_-]?home/i,
  /map[_-]?thumb/i,
  /satellite[_-]?thumb/i,
  /tile\.openstreetmap/i,
  /arcgisonline\.com/i,
  /\/api\/maps\/tile/i,
  /placeholder\.com/i,
  /unsplash\.com/i,
  /picsum\.photos/i,
];

/**
 * Checks whether a candidate image URL represents a genuine Zillow or Redfin exterior/interior
 * photograph (including their auto-captured street-front image when no interior gallery exists).
 */
export function isRealPropertyPhoto(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (!(trimmed.startsWith('/') || trimmed.startsWith('http://') || trimmed.startsWith('https://'))) {
    return false;
  }
  return !GENERIC_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Property Imagery Resolver:
 * 1. Prioritizes Zillow when it has > 3 listing photos.
 * 2. Falls back to Redfin when it has > 3 listing photos.
 * 3. When neither has > 3 uploaded listing photos, pulls any available Zillow or Redfin
 *    front-of-property street photo (>= 1 real image) so properties always display imagery.
 * 4. If 0 images exist on both portals, displays live 19x Satellite aerial imagery.
 */
export function resolveSmartPropertyMedia(
  zillowPhotos: string[] = [],
  redfinPhotos: string[] = []
): MediaGalleryResolution {
  const zillowReal = zillowPhotos.filter(isRealPropertyPhoto);
  const redfinReal = redfinPhotos.filter(isRealPropertyPhoto);

  if (zillowReal.length > 3) {
    return {
      mode: 'photos',
      selectedSource: 'zillow',
      photos: zillowReal,
      zillowRealCount: zillowReal.length,
      redfinRealCount: redfinReal.length,
      reason: `Loaded ${zillowReal.length} photos from Zillow.`,
    };
  }

  if (redfinReal.length > 3) {
    return {
      mode: 'photos',
      selectedSource: 'redfin',
      photos: redfinReal,
      zillowRealCount: zillowReal.length,
      redfinRealCount: redfinReal.length,
      reason: `Loaded ${redfinReal.length} photos from Redfin.`,
    };
  }

  if (zillowReal.length > 0 || redfinReal.length > 0) {
    const useZillow = zillowReal.length >= redfinReal.length;
    const chosen = useZillow ? zillowReal : redfinReal;
    return {
      mode: 'photos',
      selectedSource: useZillow ? 'zillow' : 'redfin',
      photos: chosen,
      zillowRealCount: zillowReal.length,
      redfinRealCount: redfinReal.length,
      reason: `Loaded ${chosen.length} front-exterior image${chosen.length > 1 ? 's' : ''} from ${useZillow ? 'Zillow' : 'Redfin'}.`,
    };
  }

  return {
    mode: 'satellite_fallback',
    selectedSource: 'satellite',
    photos: [],
    zillowRealCount: 0,
    redfinRealCount: 0,
    reason: 'No Zillow or Redfin photos found; displaying 19x aerial satellite parcel view.',
  };
}
