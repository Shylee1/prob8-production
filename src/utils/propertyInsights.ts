import type { PropertyRecord } from '../types.ts';

type SyncTz = 'ET' | 'CT' | 'MT' | 'PT';

const TZ_IANA: Record<SyncTz, string> = {
  ET: 'America/New_York',
  CT: 'America/Chicago',
  MT: 'America/Denver',
  PT: 'America/Los_Angeles',
};

const STATE_TIMEZONE_MAP: Record<string, SyncTz> = {
  CT: 'ET', DC: 'ET', DE: 'ET', FL: 'ET', GA: 'ET', IN: 'ET', KY: 'ET', MA: 'ET', MD: 'ET', ME: 'ET',
  MI: 'ET', NC: 'ET', NH: 'ET', NJ: 'ET', NY: 'ET', OH: 'ET', PA: 'ET', RI: 'ET', SC: 'ET', VA: 'ET',
  VT: 'ET', WV: 'ET',
  AL: 'CT', AR: 'CT', IA: 'CT', IL: 'CT', KS: 'CT', LA: 'CT', MN: 'CT', MO: 'CT', MS: 'CT', ND: 'CT',
  NE: 'CT', OK: 'CT', SD: 'CT', TN: 'CT', TX: 'CT', WI: 'CT',
  AZ: 'MT', CO: 'MT', ID: 'MT', MT: 'MT', NM: 'MT', UT: 'MT', WY: 'MT',
  AK: 'PT', CA: 'PT', HI: 'PT', NV: 'PT', OR: 'PT', WA: 'PT',
};

export function getTimezoneForState(stateCode: string): SyncTz {
  return STATE_TIMEZONE_MAP[(stateCode || '').trim().toUpperCase()] || 'ET';
}

export interface SyncStatusLabel {
  tz: 'ET' | 'CT' | 'MT' | 'PT';
  lastLabel: string;
  nextLabel: string;
  compact: string;
}

function getLocalParts(date: Date, ianaTz: string): { hour: number; dayKey: string; weekday: number } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: ianaTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour === '24' ? '0' : parts.hour || '0');
  const dayKey = `${parts.year}-${parts.month}-${parts.day}`;
  const weekdayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { hour, dayKey, weekday: weekdayMap[parts.weekday] ?? 1 };
}

/**
 * Formats the latest successful sync slot and next scheduled Mon-Fri slot (§6.2).
 */
export function formatSyncStatusLabel(
  lastSyncedAt: string | undefined,
  stateCode: string,
  now: Date = new Date()
): SyncStatusLabel {
  const tz = getTimezoneForState((stateCode || 'OH').toUpperCase());
  const iana = TZ_IANA[tz];
  const nowParts = getLocalParts(now, iana);

  let lastLabel = '11:00 AM Update Scheduled';
  if (lastSyncedAt) {
    const synced = new Date(lastSyncedAt);
    if (!Number.isNaN(synced.getTime())) {
      const sParts = getLocalParts(synced, iana);
      const slot = sParts.hour >= 14 ? '4:00 PM' : '11:00 AM';
      const isToday = sParts.dayKey === nowParts.dayKey;
      const yesterday = new Date(now.getTime() - 86_400_000);
      const isYesterday = sParts.dayKey === getLocalParts(yesterday, iana).dayKey;
      if (isToday) {
        lastLabel = `${slot} Update Successful`;
      } else if (isYesterday) {
        lastLabel = `${slot} Update Yesterday Successful`;
      } else {
        const shortDate = synced.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: iana });
        lastLabel = `${shortDate} ${slot} Update Successful`;
      }
    }
  }

  let nextLabel = `Next Update: 11:00 AM ${tz}`;
  if (nowParts.weekday >= 1 && nowParts.weekday <= 5) {
    if (nowParts.hour < 11) {
      nextLabel = `Next Update: 11:00 AM ${tz}`;
    } else if (nowParts.hour < 16) {
      nextLabel = `Next Update: 4:00 PM ${tz}`;
    } else {
      nextLabel = nowParts.weekday === 5 ? `Next Update: Mon 11:00 AM ${tz}` : `Next Update: Tomorrow 11:00 AM ${tz}`;
    }
  } else {
    nextLabel = `Next Update: Mon 11:00 AM ${tz}`;
  }

  return { tz, lastLabel, nextLabel, compact: `${lastLabel} · ${nextLabel}` };
}

export interface ProbateCostEstimate {
  askPrice: number;
  probateLegalFeeEst: number;
  closingCostEst: number;
  totalAcquisitionEst: number;
  estimatedNetSpread: number;
  basisNote: string;
}

/**
 * Transparent heuristic for estimated probate acquisition, legal/closing costs, and net spread (§6.2).
 */
export function estimateProbateAcquisitionCosts(property: PropertyRecord): ProbateCostEstimate {
  const askPrice = Math.max(0, Number(property.probatePrice || 0));
  const avm = Math.max(askPrice, Number(property.avmValue || 0));
  const probateLegalFeeEst = Math.round(Math.min(18_000, Math.max(3_500, avm * 0.02)));
  const closingCostEst = Math.round(Math.max(2_500, askPrice * 0.03));
  const totalAcquisitionEst = askPrice + probateLegalFeeEst + closingCostEst;
  const estimatedNetSpread = Math.round(avm - totalAcquisitionEst);
  return {
    askPrice,
    probateLegalFeeEst,
    closingCostEst,
    totalAcquisitionEst,
    estimatedNetSpread,
    basisNote: 'Estimate only (2% est. probate legal/court cap $18k + 3% buyer closing). Verify locally.',
  };
}

export interface StratifiedComps {
  renovatedArvComps: PropertyRecord['comps'];
  asIsUnrenovatedComps: PropertyRecord['comps'];
  renovatedAvgPpsf: number;
  asIsAvgPpsf: number;
  listingRecordCue: string;
  permitCue: string;
}

/**
 * Separates comparable sales into Renovated / Turnkey ARV vs As-Is / Unrenovated (§6.4)
 * so distressed comps never distort ARV.
 */
export function stratifyCompsByCondition(property: PropertyRecord): StratifiedComps {
  const comps = Array.isArray(property.comps) ? property.comps : [];
  if (comps.length === 0) {
    return {
      renovatedArvComps: [],
      asIsUnrenovatedComps: [],
      renovatedAvgPpsf: 0,
      asIsAvgPpsf: 0,
      listingRecordCue: 'Persistent Zillow/Redfin record not yet synced with comparable sales.',
      permitCue: 'Verify county building permits & reassessment year before finalizing ARV.',
    };
  }
  const sorted = [...comps].sort((a, b) => b.pricePerSqft - a.pricePerSqft);
  const mid = Math.floor(sorted.length / 2);
  const medianPpsf =
    sorted.length % 2 === 0
      ? ((sorted[mid - 1]?.pricePerSqft || 0) + (sorted[mid]?.pricePerSqft || 0)) / 2
      : sorted[mid]?.pricePerSqft || 0;
  const renovatedArvComps = sorted.filter((c) => c.pricePerSqft >= medianPpsf);
  const asIsUnrenovatedComps = sorted.filter((c) => c.pricePerSqft < medianPpsf);
  const avg = (list: typeof comps) =>
    list.length === 0 ? 0 : Math.round(list.reduce((s, c) => s + Number(c.pricePerSqft || 0), 0) / list.length);

  const zStatus = property.zillowData?.status || 'Off-Market';
  const rStatus = property.redfinData?.status || 'Off-Market';
  const photoTotal = (property.zillowData?.photos?.length || 0) + (property.redfinData?.photos?.length || 0);
  const lastYear = property.assessorData?.taxHistory?.[0]?.year;

  return {
    renovatedArvComps,
    asIsUnrenovatedComps,
    renovatedAvgPpsf: avg(renovatedArvComps),
    asIsAvgPpsf: avg(asIsUnrenovatedComps),
    listingRecordCue: `Persistent listing records: Zillow (${zStatus}) · Redfin (${rStatus}) · ${photoTotal} retained photo(s).`,
    permitCue: lastYear
      ? `Latest tax roll reassessment year: ${lastYear}. Cross-check municipal permits for unrecorded remodels.`
      : 'Cross-check municipal building permits & tax roll reassessments for unrecorded remodels.',
  };
}

export interface MarketEdgeSignals {
  executorSubstitutionAlert: boolean;
  executorSubstitutionNote: string;
  outOfStateIntestateHeat: boolean;
  outOfStateIntestateNote: string;
  daysToLettersMetric: string;
  statutoryClock: {
    daysSinceFiling: number;
    creditorClaimWindow: string;
    inventoryDeadline: string;
    sweetSpotWindow: string;
    needsSevenDayPush: boolean;
  };
}

/**
 * Computes the 4 approved Market-Edge signals & probate statutory clock (§6.4).
 */
export function detectMarketEdgeSignals(property: PropertyRecord, now: Date = new Date()): MarketEdgeSignals {
  const history = property.changeHistory || [];
  const minutes = property.courtMinutes || [];
  const substitutionEvent = history.find((e) => e.changeType === 'executor_updated');
  const substitutionMinute = minutes.find((m) =>
    /substitut|amended letters|successor executor|new counsel|withdrawal of attorney/i.test(
      `${m.title} ${m.description}`
    )
  );
  const executorSubstitutionAlert = Boolean(substitutionEvent || substitutionMinute);
  const executorSubstitutionNote = substitutionEvent
    ? `Substitution logged: ${substitutionEvent.summary}`
    : substitutionMinute
      ? `Docket minute: ${substitutionMinute.title}`
      : 'No substitution filed';

  const execAddr = (property.executorMailingAddress || '').toUpperCase();
  const stateToken = ` ${property.state.toUpperCase()} `;
  const outOfState = Boolean(
    execAddr.length > 8 &&
      !/UNKNOWN|PENDING|N\/A/.test(execAddr) &&
      !execAddr.includes(stateToken) &&
      !execAddr.endsWith(` ${property.state.toUpperCase()}`) &&
      !new RegExp(`,\\s*${property.state.toUpperCase()}(\\s+\\d{5}|$)`).test(execAddr)
  );
  const intestate =
    /intestate|no will|without will|letters of administration/i.test(
      `${property.courtDivision || ''} ${minutes.map((m) => `${m.title} ${m.description}`).join(' ')}`
    ) || !property.probateAttorney || /pro se/i.test(property.probateAttorney);
  const outOfStateIntestateHeat = outOfState && intestate;
  const outOfStateIntestateNote = outOfStateIntestateHeat
    ? 'Out-of-state executor + intestate/pro se signal — elevated distance carrying friction.'
    : outOfState
      ? 'Out-of-state executor mailing address detected.'
      : 'Local/in-state estate administration.';

  const filingMs = Date.parse(property.filingDate || '');
  const lettersMinute = minutes.find((m) => /letters testamentary|letters of administration/i.test(`${m.title} ${m.description}`));
  let daysToLettersMetric = 'N/A';
  if (!Number.isNaN(filingMs) && lettersMinute?.date) {
    const lettersMs = Date.parse(lettersMinute.date);
    if (!Number.isNaN(lettersMs) && lettersMs >= filingMs) {
      daysToLettersMetric = `${Math.max(1, Math.round((lettersMs - filingMs) / 86_400_000))}d`;
    }
  }

  const daysSinceFiling = Number.isNaN(filingMs)
    ? 0
    : Math.max(0, Math.floor((now.getTime() - filingMs) / 86_400_000));
  const creditorRemaining = Math.max(0, 120 - daysSinceFiling);
  const inventoryRemaining = Math.max(0, 60 - daysSinceFiling);
  const sweetSpotWindow =
    daysSinceFiling < 21
      ? `Opens in ${21 - daysSinceFiling}d (respect bereavement buffer)`
      : daysSinceFiling <= 60
        ? `ACTIVE (${daysSinceFiling}d post-filing)`
        : `Mature Docket (${daysSinceFiling}d) — lead with speed & certainty`;

  return {
    executorSubstitutionAlert,
    executorSubstitutionNote,
    outOfStateIntestateHeat,
    outOfStateIntestateNote,
    daysToLettersMetric,
    statutoryClock: {
      daysSinceFiling,
      creditorClaimWindow: creditorRemaining > 0 ? `~${creditorRemaining}d est. remaining (120d ref.)` : 'Past 120d ref. window',
      inventoryDeadline: inventoryRemaining > 0 ? `~${inventoryRemaining}d est. remaining (60d ref.)` : 'Past 60d ref. deadline',
      sweetSpotWindow,
      needsSevenDayPush: daysSinceFiling >= 14 && daysSinceFiling <= 21,
    },
  };
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a clean, escaped, seller-facing "How Probate Works" public-record one-pager HTML (§6.4).
 */
export function buildSellerProbateOnePagerHtml(property: PropertyRecord): string {
  const addr = escapeHtml(`${property.address}, ${property.city}, ${property.state} ${property.zip}`);
  const county = escapeHtml(`${property.county}, ${property.state}`);
  const caseNo = escapeHtml(property.probateCaseNumber || 'Public Record');
  const court = escapeHtml(property.courtName || `${property.county} Probate Court`);
  const exec = escapeHtml(property.executorName || 'Estate Personal Representative');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>How Probate Works — ${addr}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #08101C; max-width: 760px; margin: 32px auto; padding: 0 24px; line-height: 1.55; }
  h1 { font-size: 24px; margin: 0 0 6px; }
  h2 { font-size: 16px; margin: 22px 0 8px; color: #0B6B56; }
  .meta { font-size: 12px; color: #475569; border-bottom: 1px solid #E2EBEB; padding-bottom: 12px; margin-bottom: 18px; }
  .box { background: #F6F9FA; border: 1px solid #E2EBEB; border-radius: 10px; padding: 14px 16px; margin: 14px 0; font-size: 13px; }
  ol { padding-left: 20px; font-size: 14px; }
  li { margin-bottom: 8px; }
  .foot { margin-top: 28px; font-size: 11px; color: #64748B; border-top: 1px solid #E2EBEB; padding-top: 12px; }
</style>
</head>
<body>
  <h1>How Probate Real Estate Works</h1>
  <div class="meta">Prepared from public court records · ${county} · Case #${caseNo} · ${court}</div>
  <p>Dear ${exec},</p>
  <p>First, condolences on your loss. Below is a plain-English overview of how estate property transfers typically work for <strong>${addr}</strong>.</p>
  <h2>Typical 4-Step Timeline</h2>
  <ol>
    <li><strong>Petition &amp; Letters Issued:</strong> The probate court appoints a Personal Representative (Executor/Administrator) with authority to act for the estate.</li>
    <li><strong>Inventory &amp; Creditor Notice:</strong> Assets, liens, and taxes are inventoried and creditors receive a statutory notice window (varies by state).</li>
    <li><strong>Property Options:</strong> The estate may keep, list traditionally with an agent, or sell directly <em>as-is</em> (no repairs, cleanout, or commissions required) subject to any required court approval.</li>
    <li><strong>Title Payoff &amp; Closing:</strong> Closing proceeds pay recorded liens/mortgages directly through a licensed title company or closing attorney, with net funds distributed to the estate.</li>
  </ol>
  <div class="box"><strong>Important Notice:</strong> This handout is informational only and not legal, tax, or financial advice. Always consult your licensed probate attorney before signing any agreement or deed.</div>
  <div class="foot">Informational summary generated via Prob8 public-record tools · ${addr} · Case #${caseNo}</div>
</body>
</html>`;
}
