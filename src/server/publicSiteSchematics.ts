/**
 * Custom architectural inline SVG drawings & 3D isometric blueprint schematics
 * grounded 100% in Prob8's real system architecture. Zero external image dependencies.
 */

export const BRAND_MARK_SVG = `<svg class="brand-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
  <polygon points="12 2.5 21 7.6 21 16.4 12 21.5 3 16.4 3 7.6"/>
  <path d="M12 2.5v19M3 7.6l9 5.2 9-5.2"/>
</svg>`;

/**
 * Hero 4-Plane Isometric 3D Blueprint Schematic.
 * Scrolls apart cleanly in 3D space (--explode) and highlights individual layers on tab click.
 */
export function renderHeroIsometricBlueprint(): string {
  return `
  <div class="iso-wrapper" id="blueprint-hero-iso">
    <div class="iso-stage" aria-label="Interactive four-layer Prob8 architecture blueprint">
      <div class="iso-stack" id="iso-stack">
        <div class="iso-plane" data-idx="0" role="button" tabindex="0" aria-label="Inspect Layer 01: County Plat and Parcel Grid">
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <span class="iso-plane-title">01 / PLAT GRID</span>
            <span class="mono muted" style="font-size:10px;">3,143 COUNTIES</span>
          </div>
          <svg class="iso-plane-svg" viewBox="0 0 280 116" fill="none" stroke="currentColor" stroke-width="1">
            <path d="M12 20H268M12 44H268M12 68H268M12 92H268M44 10V106M104 10V106M164 10V106M224 10V106" stroke-opacity="0.28"/>
            <rect x="44" y="20" width="60" height="48" stroke="#52D1AC" stroke-width="1.4" fill="rgba(82,209,172,0.08)"/>
            <rect x="104" y="44" width="60" height="48" stroke-opacity="0.68"/>
            <rect x="164" y="20" width="60" height="48" stroke-opacity="0.52"/>
            <circle cx="74" cy="44" r="4" fill="#52D1AC" stroke="none"/>
            <circle cx="134" cy="68" r="3" fill="currentColor" stroke="none"/>
            <circle cx="194" cy="44" r="3" fill="currentColor" stroke="none"/>
            <path d="M74 44L134 68L194 44" stroke="#52D1AC" stroke-dasharray="3 3" stroke-opacity="0.7"/>
            <text x="48" y="15" fill="currentColor" font-size="8" font-family="JetBrains Mono" opacity="0.7">APN 010-084210</text>
            <text x="168" y="102" fill="#52D1AC" font-size="8" font-family="JetBrains Mono">ZCTA INDEX</text>
          </svg>
          <div class="iso-plane-sub">Offline Spatial Gazetteer</div>
        </div>

        <div class="iso-plane" data-idx="1" role="button" tabindex="0" aria-label="Inspect Layer 02: Court Docket and Delta Sync">
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <span class="iso-plane-title">02 / DOCKET SYNC</span>
            <span class="mono muted" style="font-size:10px;">8X WEEKDAY</span>
          </div>
          <svg class="iso-plane-svg" viewBox="0 0 280 116" fill="none" stroke="currentColor" stroke-width="1">
            <rect x="16" y="18" width="110" height="80" stroke-opacity="0.55"/>
            <path d="M26 34H106M26 48H94M26 62H112M26 76H80" stroke-opacity="0.65"/>
            <path d="M126 58H160" stroke="#52D1AC" stroke-width="1.4" stroke-dasharray="3 2"/>
            <polygon points="160,54 168,58 160,62" fill="#52D1AC" stroke="none"/>
            <rect x="170" y="18" width="94" height="80" stroke="#52D1AC" stroke-width="1.3" fill="rgba(82,209,172,0.06)"/>
            <text x="180" y="38" fill="#52D1AC" font-size="9" font-family="JetBrains Mono">SHA-256</text>
            <path d="M180 50H252M180 62H238M180 74H248" stroke="#52D1AC" stroke-opacity="0.72"/>
            <text x="20" y="110" fill="currentColor" font-size="8" font-family="JetBrains Mono" opacity="0.7">11:00 / 16:00 ET·CT·MT·PT</text>
          </svg>
          <div class="iso-plane-sub">Delta Minutes &amp; PDF Triage</div>
        </div>

        <div class="iso-plane" data-idx="2" role="button" tabindex="0" aria-label="Inspect Layer 03: BFF Underwriting Plane">
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <span class="iso-plane-title">03 / UNDERWRITE</span>
            <span class="mono muted" style="font-size:10px;">BFF ENGINE</span>
          </div>
          <svg class="iso-plane-svg" viewBox="0 0 280 116" fill="none" stroke="currentColor" stroke-width="1">
            <path d="M22 92H258" stroke-opacity="0.5"/>
            <path d="M22 22V92" stroke-opacity="0.5"/>
            <rect x="44" y="42" width="38" height="50" stroke-opacity="0.65" fill="rgba(176,206,238,0.1)"/>
            <rect x="98" y="28" width="38" height="64" stroke="#52D1AC" stroke-width="1.3" fill="rgba(82,209,172,0.18)"/>
            <rect x="152" y="56" width="38" height="36" stroke-opacity="0.65" fill="rgba(176,206,238,0.1)"/>
            <rect x="206" y="34" width="38" height="58" stroke="#52D1AC" stroke-width="1.2" fill="rgba(82,209,172,0.1)"/>
            <path d="M40 48L117 24L171 50L225 30" stroke="#52D1AC" stroke-width="1.2" stroke-dasharray="4 3"/>
            <text x="44" y="106" fill="currentColor" font-size="8" font-family="JetBrains Mono" opacity="0.72">AS-IS</text>
            <text x="103" y="106" fill="#52D1AC" font-size="8" font-family="JetBrains Mono">ARV</text>
            <text x="154" y="106" fill="currentColor" font-size="8" font-family="JetBrains Mono" opacity="0.72">REHAB</text>
            <text x="210" y="106" fill="#52D1AC" font-size="8" font-family="JetBrains Mono">MAO</text>
          </svg>
          <div class="iso-plane-sub">Condition-Stratified Valuation</div>
        </div>

        <div class="iso-plane active" data-idx="3" role="button" tabindex="0" aria-label="Inspect Layer 04: 51-Jurisdiction Compliance and Vaults">
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <span class="iso-plane-title">04 / GUARDRAILS</span>
            <span class="mono muted" style="font-size:10px;">51 STATES + DC</span>
          </div>
          <svg class="iso-plane-svg" viewBox="0 0 280 116" fill="none" stroke="currentColor" stroke-width="1">
            <rect x="16" y="18" width="60" height="32" stroke="#52D1AC" fill="rgba(82,209,172,0.1)"/>
            <rect x="110" y="18" width="60" height="32" stroke-opacity="0.75"/>
            <rect x="204" y="18" width="60" height="32" stroke-opacity="0.75"/>
            <rect x="63" y="68" width="60" height="32" stroke-opacity="0.75"/>
            <rect x="157" y="68" width="60" height="32" stroke="#52D1AC" fill="rgba(82,209,172,0.08)"/>
            <path d="M76 34H110M170 34H204M46 50L93 68M140 50L93 68M140 50L187 68M234 50L187 68" stroke="#52D1AC" stroke-opacity="0.65"/>
            <text x="27" y="38" fill="#52D1AC" font-size="8" font-family="JetBrains Mono">V1 PROP</text>
            <text x="122" y="38" fill="currentColor" font-size="8" font-family="JetBrains Mono">V2 CRM</text>
            <text x="216" y="38" fill="currentColor" font-size="8" font-family="JetBrains Mono">V3 AFF</text>
            <text x="74" y="88" fill="currentColor" font-size="8" font-family="JetBrains Mono">V4 AUD</text>
            <text x="168" y="88" fill="#52D1AC" font-size="8" font-family="JetBrains Mono">V5 MAP</text>
          </svg>
          <div class="iso-plane-sub">TCPA Engine &amp; 5-Vault Brain</div>
        </div>
      </div>
    </div>

    <div class="seg-tabs" role="tablist" aria-label="Architecture Blueprint Layers" style="margin-top:16px;">
      <button type="button" class="seg-btn" data-layer-btn="0" role="tab" aria-selected="false">01. Plat</button>
      <button type="button" class="seg-btn" data-layer-btn="1" role="tab" aria-selected="false">02. Sync</button>
      <button type="button" class="seg-btn" data-layer-btn="2" role="tab" aria-selected="false">03. Underwrite</button>
      <button type="button" class="seg-btn active" data-layer-btn="3" role="tab" aria-selected="true">04. Vaults</button>
    </div>
    <p id="iso-readout" class="muted" style="font-size:13.5px;margin-top:12px;text-align:center;max-width:46ch;">
      Strictest Home vs. Property state TCPA curfews, 5 isolated knowledge vaults, and immutable audit trails.
    </p>
  </div>`;
}

/**
 * Affiliate Attribution Pipeline Vector Schematic (for /affiliates).
 * Depicts the exact live code path from ?ref=CODE -> 60-day cookie -> DB profile -> UNIQUE webhook -> NET-30 payout.
 */
export function renderAffiliatePipelineSvg(): string {
  return `
  <div class="sheet" style="padding:26px;">
    <p class="kicker" style="margin-bottom:8px;">Attribution &amp; Settlement Schematic</p>
    <p class="muted" style="font-size:13.5px;margin-bottom:18px;">How every click survives cleared cookies, upgrades, and payment gateway changes.</p>
    <svg viewBox="0 0 920 190" style="width:100%;height:auto;display:block;" fill="none" role="img" aria-label="Affiliate attribution pipeline from referral click to NET-30 payout">
      <defs>
        <marker id="bp-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#52D1AC"/>
        </marker>
      </defs>
      <g stroke="rgba(176,206,238,0.16)" stroke-width="1">
        <line x1="0" y1="95" x2="920" y2="95" stroke-dasharray="4 6"/>
      </g>

      <!-- Node 1 -->
      <rect x="8" y="34" width="152" height="122" fill="#06101F" stroke="rgba(176,206,238,0.34)" stroke-width="1"/>
      <text x="22" y="60" fill="#52D1AC" font-size="11" font-family="JetBrains Mono" font-weight="600">01 / CLICK</text>
      <text x="22" y="84" fill="#F6FAFF" font-size="14" font-family="Plus Jakarta Sans" font-weight="700">?ref=CODE</text>
      <text x="22" y="108" fill="#9BB2CE" font-size="11" font-family="DM Sans">60-day referral</text>
      <text x="22" y="124" fill="#9BB2CE" font-size="11" font-family="DM Sans">cookie recorded</text>
      <line x1="160" y1="95" x2="196" y2="95" stroke="#52D1AC" stroke-width="1.5" marker-end="url(#bp-arrow)"/>

      <!-- Node 2 -->
      <rect x="198" y="34" width="152" height="122" fill="#06101F" stroke="rgba(82,209,172,0.52)" stroke-width="1.2"/>
      <text x="212" y="60" fill="#52D1AC" font-size="11" font-family="JetBrains Mono" font-weight="600">02 / ACCOUNT</text>
      <text x="212" y="84" fill="#F6FAFF" font-size="14" font-family="Plus Jakarta Sans" font-weight="700">DB Profile Bind</text>
      <text x="212" y="108" fill="#9BB2CE" font-size="11" font-family="DM Sans">referredByAffiliateId</text>
      <text x="212" y="124" fill="#9BB2CE" font-size="11" font-family="DM Sans">persists past cookies</text>
      <line x1="350" y1="95" x2="386" y2="95" stroke="#52D1AC" stroke-width="1.5" marker-end="url(#bp-arrow)"/>

      <!-- Node 3 -->
      <rect x="388" y="34" width="152" height="122" fill="#06101F" stroke="rgba(176,206,238,0.34)" stroke-width="1"/>
      <text x="402" y="60" fill="#52D1AC" font-size="11" font-family="JetBrains Mono" font-weight="600">03 / WEBHOOK</text>
      <text x="402" y="84" fill="#F6FAFF" font-size="14" font-family="Plus Jakarta Sans" font-weight="700">Idempotent Lock</text>
      <text x="402" y="108" fill="#9BB2CE" font-size="11" font-family="DM Sans">UNIQUE provider +</text>
      <text x="402" y="124" fill="#9BB2CE" font-size="11" font-family="DM Sans">transaction_id key</text>
      <line x1="540" y1="95" x2="576" y2="95" stroke="#52D1AC" stroke-width="1.5" marker-end="url(#bp-arrow)"/>

      <!-- Node 4 -->
      <rect x="578" y="34" width="152" height="122" fill="#06101F" stroke="rgba(176,206,238,0.34)" stroke-width="1"/>
      <text x="592" y="60" fill="#52D1AC" font-size="11" font-family="JetBrains Mono" font-weight="600">04 / LEDGER</text>
      <text x="592" y="84" fill="#F6FAFF" font-size="14" font-family="Plus Jakarta Sans" font-weight="700">NET-30 State</text>
      <text x="592" y="108" fill="#9BB2CE" font-size="11" font-family="DM Sans">pending → approved</text>
      <text x="592" y="124" fill="#9BB2CE" font-size="11" font-family="DM Sans">→ paid / reversed</text>
      <line x1="730" y1="95" x2="766" y2="95" stroke="#52D1AC" stroke-width="1.5" marker-end="url(#bp-arrow)"/>

      <!-- Node 5 -->
      <rect x="768" y="34" width="144" height="122" fill="#06101F" stroke="rgba(82,209,172,0.52)" stroke-width="1.2"/>
      <text x="782" y="60" fill="#52D1AC" font-size="11" font-family="JetBrains Mono" font-weight="600">05 / PAYOUT</text>
      <text x="782" y="84" fill="#F6FAFF" font-size="14" font-family="Plus Jakarta Sans" font-weight="700">$50 Min Rail</text>
      <text x="782" y="108" fill="#9BB2CE" font-size="11" font-family="DM Sans">PayPal, Hyperwallet,</text>
      <text x="782" y="124" fill="#9BB2CE" font-size="11" font-family="DM Sans">or ACH + 1099-NEC</text>
    </svg>
  </div>`;
}

/**
 * Five-Vault Second Brain Architecture Blueprint SVG.
 */
export function renderFiveVaultSvg(): string {
  return `
  <svg viewBox="0 0 760 250" style="width:100%;height:auto;display:block;" fill="none" role="img" aria-label="Prob8 five-vault programmatic Second Brain architecture diagram">
    <path d="M12 125H748" stroke="rgba(176,206,238,0.14)" stroke-dasharray="3 5"/>
    <rect x="290" y="88" width="180" height="74" fill="#08162B" stroke="#52D1AC" stroke-width="1.4"/>
    <text x="380" y="118" text-anchor="middle" fill="#52D1AC" font-size="11" font-family="JetBrains Mono" font-weight="600">CUSTODIAN</text>
    <text x="380" y="140" text-anchor="middle" fill="#F6FAFF" font-size="13.5" font-family="Plus Jakarta Sans" font-weight="700">SHA-256 + vault_lint</text>

    <path d="M290 106L180 54M290 144L180 196M470 106L580 54M470 144L580 196M380 88V48" stroke="rgba(82,209,172,0.58)" stroke-width="1.2"/>

    <rect x="16" y="18" width="164" height="72" fill="#06101F" stroke="rgba(176,206,238,0.34)"/>
    <text x="30" y="46" fill="#52D1AC" font-size="10.5" font-family="JetBrains Mono">VAULT 1</text>
    <text x="30" y="68" fill="#F6FAFF" font-size="13.5" font-family="Plus Jakarta Sans" font-weight="600">Probate Properties</text>

    <rect x="16" y="160" width="164" height="72" fill="#06101F" stroke="rgba(176,206,238,0.34)"/>
    <text x="30" y="188" fill="#52D1AC" font-size="10.5" font-family="JetBrains Mono">VAULT 2</text>
    <text x="30" y="210" fill="#F6FAFF" font-size="13.5" font-family="Plus Jakarta Sans" font-weight="600">Users &amp; Pipeline CRM</text>

    <rect x="580" y="18" width="164" height="72" fill="#06101F" stroke="rgba(176,206,238,0.34)"/>
    <text x="594" y="46" fill="#52D1AC" font-size="10.5" font-family="JetBrains Mono">VAULT 3</text>
    <text x="594" y="68" fill="#F6FAFF" font-size="13.5" font-family="Plus Jakarta Sans" font-weight="600">Affiliate Partners</text>

    <rect x="580" y="160" width="164" height="72" fill="#06101F" stroke="rgba(176,206,238,0.34)"/>
    <text x="594" y="188" fill="#52D1AC" font-size="10.5" font-family="JetBrains Mono">VAULT 4</text>
    <text x="594" y="210" fill="#F6FAFF" font-size="13.5" font-family="Plus Jakarta Sans" font-weight="600">Audit &amp; Compliance</text>

    <rect x="298" y="4" width="164" height="44" fill="#06101F" stroke="rgba(176,206,238,0.34)"/>
    <text x="380" y="30" text-anchor="middle" fill="#F6FAFF" font-size="12" font-family="JetBrains Mono">VAULT 5 · MAP TILES</text>
  </svg>`;
}

/**
 * Weekday 8-slot courthouse sync timeline schematic (11 AM & 4 PM ET/CT/MT/PT).
 */
export function renderSyncTimelineSvg(): string {
  return `
  <svg viewBox="0 0 820 120" style="width:100%;height:auto;display:block;" fill="none" role="img" aria-label="Monday through Friday 11:00 AM and 4:00 PM courthouse sync schedule across ET, CT, MT, and PT">
    <line x1="28" y1="54" x2="792" y2="54" stroke="rgba(176,206,238,0.36)" stroke-width="1.2"/>
    ${[
      { x: 64, t: '11:00', z: 'ET' },
      { x: 162, t: '11:00', z: 'CT' },
      { x: 260, t: '11:00', z: 'MT' },
      { x: 358, t: '11:00', z: 'PT' },
      { x: 462, t: '16:00', z: 'ET' },
      { x: 560, t: '16:00', z: 'CT' },
      { x: 658, t: '16:00', z: 'MT' },
      { x: 756, t: '16:00', z: 'PT' },
    ]
      .map(
        (slot) => `
      <line x1="${slot.x}" y1="40" x2="${slot.x}" y2="68" stroke="#52D1AC" stroke-width="1.5"/>
      <rect x="${slot.x - 4}" y="50" width="8" height="8" fill="#52D1AC"/>
      <text x="${slot.x}" y="28" text-anchor="middle" fill="#F6FAFF" font-size="12" font-family="JetBrains Mono" font-weight="600">${slot.t}</text>
      <text x="${slot.x}" y="90" text-anchor="middle" fill="#9BB2CE" font-size="11" font-family="JetBrains Mono">${slot.z}</text>
    `
      )
      .join('')}
  </svg>`;
}
