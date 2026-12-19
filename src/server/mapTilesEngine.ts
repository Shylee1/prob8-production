import crypto from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { ComparableSale, PropertyRecord } from '../types.ts';
import type { BrainVaultNodeInput } from './persistenceStore.ts';
import { SPATIAL_GAZETTEER_COUNTIES, STATE_BOUNDING_BOXES } from './geoIndex/spatialGazetteer.ts';

export type SelfHostedTileMode = 'roadmap' | 'satellite' | 'hybrid';

function tileXToLng(x: number, z: number): number {
  return (x / Math.pow(2, z)) * 360 - 180;
}

function tileYToLat(y: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function tileHash(z: number, x: number, y: number, salt: number): number {
  const h = (((z * 73856093) ^ (x * 19349663) ^ (y * 83492791) ^ (salt * 2654435761)) >>> 0) % 10000;
  return h / 10000;
}

/**
 * Self-hosted 256x256 vector/SVG map tile generator served from /api/maps/tile/:mode/:z/:x/:y.
 * Eliminates external tile.openstreetmap.org & server.arcgisonline.com requests 100%.
 */
export function renderSelfHostedMapTileSvg(mode: SelfHostedTileMode, z: number, x: number, y: number): string {
  const clampedZ = Math.max(0, Math.min(20, Math.floor(z)));
  const maxIndex = Math.pow(2, clampedZ);
  const normX = ((Math.floor(x) % maxIndex) + maxIndex) % maxIndex;
  const clampedY = Math.max(0, Math.min(maxIndex - 1, Math.floor(y)));

  const west = tileXToLng(normX, clampedZ);
  const east = tileXToLng(normX + 1, clampedZ);
  const north = tileYToLat(clampedY, clampedZ);
  const south = tileYToLat(clampedY + 1, clampedZ);

  const isSatellite = mode === 'satellite' || mode === 'hybrid';
  const bg = mode === 'satellite' ? '#0C1B24' : mode === 'hybrid' ? '#081520' : '#F4F8F7';
  const gridStroke = isSatellite ? '#163040' : '#DFECE9';
  const parcelStroke = isSatellite ? '#1E4658' : '#CFE0DC';
  const roadStroke = mode === 'hybrid' ? '#4ECBA8' : isSatellite ? '#2B5B6C' : '#FFFFFF';
  const roadOutline = isSatellite ? '#040B11' : '#B7CEC8';
  const highwayStroke = mode === 'hybrid' ? '#8DF4D6' : isSatellite ? '#35A98A' : '#0B6B56';

  const elements: string[] = [];

  // Subtle terrain blocks or civic parks at medium-high zoom
  if (clampedZ >= 7) {
    for (let i = 0; i < 4; i++) {
      const rx = Math.round(tileHash(clampedZ, normX, clampedY, 10 + i) * 180);
      const ry = Math.round(tileHash(clampedZ, normX, clampedY, 20 + i) * 180);
      const rw = 34 + Math.round(tileHash(clampedZ, normX, clampedY, 30 + i) * 52);
      const rh = 28 + Math.round(tileHash(clampedZ, normX, clampedY, 40 + i) * 48);
      const fill = isSatellite
        ? i % 2 === 0
          ? '#10262E'
          : '#0D2129'
        : i % 2 === 0
          ? '#E5F5EE'
          : '#EBF3F5';
      elements.push(`<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="4" fill="${fill}" opacity="0.82"/>`);
    }
  }

  // Parcel & street grid density scaling cleanly by zoom level
  const step = clampedZ >= 16 ? 32 : clampedZ >= 12 ? 64 : 128;
  for (let pos = step; pos < 256; pos += step) {
    const stroke = pos % 64 === 0 ? gridStroke : parcelStroke;
    elements.push(`<line x1="${pos}" y1="0" x2="${pos}" y2="256" stroke="${stroke}" stroke-width="1" opacity="0.65"/>`);
    elements.push(`<line x1="0" y1="${pos}" x2="256" y2="${pos}" stroke="${stroke}" stroke-width="1" opacity="0.65"/>`);
  }

  // State bounding outline boxes projected into tile coordinates (macro/regional awareness)
  if (clampedZ >= 2 && clampedZ <= 12) {
    for (const [stateCode, [sLat, nLat, wLng, eLng]] of Object.entries(STATE_BOUNDING_BOXES)) {
      if (eLng < west || wLng > east || nLat < south || sLat > north) continue;
      const sx1 = ((wLng - west) / Math.max(0.0001, east - west)) * 256;
      const sx2 = ((eLng - west) / Math.max(0.0001, east - west)) * 256;
      const sy1 = ((north - nLat) / Math.max(0.0001, north - south)) * 256;
      const sy2 = ((north - sLat) / Math.max(0.0001, north - south)) * 256;
      elements.push(
        `<rect x="${sx1.toFixed(1)}" y="${sy1.toFixed(1)}" width="${Math.max(4, sx2 - sx1).toFixed(1)}" height="${Math.max(4, sy2 - sy1).toFixed(1)}" fill="none" stroke="${highwayStroke}" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.55"/>`
      );
      const cx = (sx1 + sx2) / 2;
      const cy = (sy1 + sy2) / 2;
      if (cx >= 12 && cx <= 244 && cy >= 12 && cy <= 244 && clampedZ >= 3 && clampedZ <= 8) {
        elements.push(
          `<text x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" text-anchor="middle" fill="${
            isSatellite ? '#8DF4D6' : '#08101C'
          }" font-family="monospace" font-size="11" font-weight="700" opacity="0.85">${stateCode}</text>`
        );
      }
    }
  }

  // Render major city/county nodes inside tile viewport
  if (clampedZ >= 4 && clampedZ <= 14) {
    for (const entry of SPATIAL_GAZETTEER_COUNTIES) {
      if (entry.lng < west || entry.lng > east || entry.lat < south || entry.lat > north) continue;
      const px = ((entry.lng - west) / Math.max(0.0001, east - west)) * 256;
      const py = ((north - entry.lat) / Math.max(0.0001, north - south)) * 256;
      elements.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.5" fill="${highwayStroke}"/>`);
      if (px > 18 && px < 220 && clampedZ >= 6) {
        elements.push(
          `<text x="${(px + 5).toFixed(1)}" y="${(py + 3).toFixed(1)}" fill="${
            isSatellite ? '#D2F7EC' : '#0B6B56'
          }" font-family="sans-serif" font-size="9" font-weight="600">${entry.city}</text>`
        );
      }
    }
  }

  // Deterministic arterial & collector road lines at street zoom
  if (clampedZ >= 9) {
    const a1 = Math.round(tileHash(clampedZ, normX, clampedY, 91) * 200) + 28;
    const a2 = Math.round(tileHash(clampedZ, normX, clampedY, 92) * 200) + 28;
    elements.push(
      `<path d="M -8 ${a1} Q 128 ${(a1 + a2) >> 1} 264 ${a2}" fill="none" stroke="${roadOutline}" stroke-width="${
        clampedZ >= 15 ? 7 : 4
      }" opacity="0.65"/>`,
      `<path d="M -8 ${a1} Q 128 ${(a1 + a2) >> 1} 264 ${a2}" fill="none" stroke="${roadStroke}" stroke-width="${
        clampedZ >= 15 ? 4.5 : 2.2
      }" opacity="0.9"/>`
    );

    if (clampedZ >= 15) {
      // Parcel footprints along arterial street
      for (let lot = 20; lot <= 220; lot += 40) {
        const lotH = 16 + Math.round(tileHash(clampedZ, normX, clampedY, lot) * 14);
        elements.push(
          `<rect x="${lot}" y="${Math.max(12, a1 - 36)}" width="26" height="${lotH}" rx="2" fill="${
            isSatellite ? '#173A4A' : '#E2EBEB'
          }" stroke="${parcelStroke}" stroke-width="1"/>`
        );
      }
    }
  }

  const labelOpacity = mode === 'hybrid' ? '0.45' : '0.22';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" shape-rendering="geometricPrecision"><rect width="256" height="256" fill="${bg}"/>${elements.join(
    ''
  )}<text x="6" y="248" fill="${
    isSatellite ? '#8DF4D6' : '#08101C'
  }" font-family="monospace" font-size="8" opacity="${labelOpacity}">PROB8 VECTOR z${clampedZ}/${normX}/${clampedY}</text></svg>`;
}

export function buildVault5MapNodes(): BrainVaultNodeInput[] {
  return SPATIAL_GAZETTEER_COUNTIES.map((entry) => {
    const slug = `${entry.state.toLowerCase()}-${entry.city.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const body = `---\nvault: maps\nstate: ${entry.state}\ncounty: ${entry.county}\ncity: ${entry.city}\nzip: ${entry.zip}\nlat: ${entry.lat}\nlng: ${entry.lng}\n---\n# ${entry.city}, ${entry.state} (${entry.county})\n- Self-hosted tile origin: /api/maps/tile/{mode}/{z}/{x}/{y}\n- Bounding Box: ${entry.boundingBox.join(', ')}\n`;
    return {
      vaultScope: 'maps',
      vaultPath: `Vault_5_Maps_Geospatial/${entry.state}/${slug}.md`,
      slug,
      title: `${entry.city}, ${entry.state} Map Index`,
      nodeType: 'geospatial_index',
      stateCode: entry.state,
      countyName: entry.county,
      frontmatter: { lat: entry.lat, lng: entry.lng, zip: entry.zip, boundingBox: entry.boundingBox },
      markdownBody: body,
      tags: ['vault-5', 'maps', entry.state.toLowerCase()],
      contentSha256: crypto.createHash('sha256').update(body).digest('hex'),
      lintStatus: 'verified',
    };
  });
}

/**
 * Built-in USPS Direct Mail PDF generator using pdf-lib (zero external Lob.com dependency).
 */
export async function generateMailMergePdf(input: {
  recipientName: string;
  mailingAddress: string;
  city?: string;
  state?: string;
  zip?: string;
  templateType?: string;
  senderName?: string;
  senderEmail?: string;
  propertyAddress?: string;
  caseNumber?: string;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const green = rgb(11 / 255, 107 / 255, 86 / 255);
  const ink = rgb(8 / 255, 16 / 255, 28 / 255);
  const muted = rgb(90 / 255, 104 / 255, 122 / 255);

  const todayStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  page.drawText('PROB8 VERIFIED ESTATE CORRESPONDENCE', {
    x: 54,
    y: 736,
    size: 10,
    font: bold,
    color: green,
  });
  page.drawText(input.senderName || 'Principal Estate Acquisitions Desk', {
    x: 54,
    y: 718,
    size: 11,
    font: bold,
    color: ink,
  });
  if (input.senderEmail) {
    page.drawText(input.senderEmail, { x: 54, y: 703, size: 9.5, font: regular, color: muted });
  }
  page.drawText(todayStr, { x: 54, y: 676, size: 10, font: regular, color: ink });

  const destCityLine = [input.city, input.state, input.zip].filter(Boolean).join(', ');
  page.drawText(input.recipientName, { x: 54, y: 642, size: 11, font: bold, color: ink });
  page.drawText(input.mailingAddress, { x: 54, y: 626, size: 10.5, font: regular, color: ink });
  if (destCityLine) {
    page.drawText(destCityLine, { x: 54, y: 611, size: 10.5, font: regular, color: ink });
  }

  page.drawText(`RE: ${input.templateType || 'Respectful As-Is Estate Purchase Proposal'}`, {
    x: 54,
    y: 572,
    size: 11.5,
    font: bold,
    color: green,
  });
  if (input.propertyAddress || input.caseNumber) {
    page.drawText(
      `Subject Property: ${input.propertyAddress || input.mailingAddress}${
        input.caseNumber ? ` · Docket #${input.caseNumber}` : ''
      }`,
      { x: 54, y: 554, size: 9.5, font: regular, color: muted }
    );
  }

  const paragraphs = [
    `Dear ${input.recipientName},`,
    `Please accept my sincere condolences during your family's estate administration. I am a local principal property buyer reaching out respectfully regarding ${
      input.propertyAddress || input.mailingAddress
    }.`,
    `If settling the estate is easier without contractor repairs, cleanouts, realtor showings, or commissions, I can provide a straightforward written as-is purchase proposal closing directly through an insured title/escrow company on your timeline.`,
    `There is zero obligation. Reply at your convenience if you would like to review a clean closing net sheet or take time before making any decisions.`,
    `Respectfully,\n${input.senderName || 'Estate Acquisitions Principal'}`,
  ];

  let cursorY = 514;
  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > 84) {
        page.drawText(line, { x: 54, y: cursorY, size: 10.5, font: regular, color: ink });
        cursorY -= 16;
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) {
      page.drawText(line, { x: 54, y: cursorY, size: 10.5, font: regular, color: ink });
      cursorY -= 16;
    }
    cursorY -= 12;
  }

  page.drawText(
    'Generated natively via Prob8 Self-Hosted USPS PDF Engine · Non-affiliated private correspondence.',
    { x: 54, y: 46, size: 8, font: regular, color: muted }
  );

  return doc.save();
}

/**
 * Self-hosted AVM / CMA comparable calculator using persisted corpus records.
 */
export function computeBuiltInAvmComps(
  target: PropertyRecord,
  corpus: PropertyRecord[]
): {
  estimatedArv: number;
  avgPricePerSqft: number;
  compsCount: number;
  comps: ComparableSale[];
} {
  const sameState = corpus.filter(
    (p) => p.id !== target.id && p.state.toUpperCase() === target.state.toUpperCase() && p.sqft > 200
  );
  const existingComps = Array.isArray(target.comps) ? target.comps : [];
  const derivedFromCorpus: ComparableSale[] = sameState.slice(0, 4).map((p) => {
    const dist = Math.hypot(p.lat - target.lat, p.lng - target.lng) * 69;
    const ppsf = Math.max(40, Math.round(p.avmValue / Math.max(400, p.sqft)));
    return {
      address: p.address,
      soldPrice: p.avmValue,
      soldDate: p.lastSyncedAt.slice(0, 10),
      sqft: p.sqft,
      beds: p.beds,
      baths: p.baths,
      distanceMiles: Number(Math.max(0.2, dist).toFixed(2)),
      pricePerSqft: ppsf,
    };
  });

  const combined = [...existingComps, ...derivedFromCorpus].slice(0, 6);
  const avgPricePerSqft =
    combined.length > 0
      ? Math.round(combined.reduce((sum, c) => sum + c.pricePerSqft, 0) / combined.length)
      : Math.max(85, Math.round(target.avmValue / Math.max(400, target.sqft)));
  const estimatedArv = Math.max(
    25000,
    Math.round(avgPricePerSqft * Math.max(500, target.sqft))
  );
  return {
    estimatedArv,
    avgPricePerSqft,
    compsCount: combined.length,
    comps: combined,
  };
}
