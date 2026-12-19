import crypto from 'node:crypto';
import TurndownService from 'turndown';
import type { PropertyRecord } from '../types.ts';
import type { BrainVaultNodeInput } from './persistenceStore.ts';

export type VaultScope = 'properties' | 'users' | 'affiliates' | 'admin' | 'maps';

export const VAULT_DEFINITIONS: Record<VaultScope, { vaultNumber: number; title: string; description: string }> = {
  properties: {
    vaultNumber: 1,
    title: 'Vault 1 — Probate Properties',
    description: 'Canonical property nodes, court minutes, docket PDFs, media, assessor specs, delta history, timing signals, and cached on-demand skip-trace contacts.',
  },
  users: {
    vaultNumber: 2,
    title: 'Vault 2 — Investor Users & CRM',
    description: 'Investor workspaces, saved pipelines, Buy-Boxes, contacts, and communication logs.',
  },
  affiliates: {
    vaultNumber: 3,
    title: 'Vault 3 — Affiliate Partners',
    description: 'Affiliate referrals, commission ledgers, payout status, and marketing dossiers.',
  },
  admin: {
    vaultNumber: 4,
    title: 'Vault 4 — Admin, Audit & Compliance',
    description: '51-jurisdiction statutory rules, immutable audit logs, DSAR requests, and triage notes.',
  },
  maps: {
    vaultNumber: 5,
    title: 'Vault 5 — Maps & Geospatial Tiles',
    description: 'Offline US gazetteer anchors, state bounding boxes, and vector/SVG map tile indices.',
  },
};

const turndown = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-' });

export function htmlToVaultMarkdown(html: string): string {
  if (!html || typeof html !== 'string') return '';
  return turndown.turndown(html).trim();
}

export function buildYamlFrontmatter(meta: Record<string, string | number | boolean | string[] | undefined>): string {
  const lines = ['---'];
  for (const [k, v] of Object.entries(meta)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      lines.push(`${k}: [${v.map((item) => JSON.stringify(item)).join(', ')}]`);
    } else if (typeof v === 'string') {
      lines.push(`${k}: ${JSON.stringify(v)}`);
    } else {
      lines.push(`${k}: ${String(v)}`);
    }
  }
  lines.push('---');
  return lines.join('\n');
}

function safeSlug(raw?: string | null): string {
  return (raw || 'unknown')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'unknown';
}

export interface OsintDorkTemplate {
  label: string;
  query: string;
  searchUrl: string;
}

export function buildOsintDorkTemplates(property: PropertyRecord): OsintDorkTemplate[] {
  const state = property.state || 'US';
  const county = property.county || '';
  const executor = property.executorName || property.decedentName || '';
  const addr = `${property.address}, ${property.city}, ${state}`;

  const queries: Array<{ label: string; query: string }> = [
    {
      label: 'Personal Representative & Heir Public Record Search',
      query: `"${executor}" "${county}" "${state}" (probate OR executor OR heir OR phone)`,
    },
    {
      label: 'County Probate Docket & Court PDF Lookup',
      query: `"${property.probateCaseNumber}" "${county}" "${state}" filetype:pdf`,
    },
    {
      label: 'Property Address / Lien / Listing History',
      query: `"${addr}" (zillow OR redfin OR tax OR lien OR estate)`,
    },
  ];

  return queries.map((q) => ({
    label: q.label,
    query: q.query,
    searchUrl: `https://duckduckgo.com/?q=${encodeURIComponent(q.query)}`,
  }));
}

export interface CanonicalPropertyVaultTree {
  rootPath: string;
  rootNode: BrainVaultNodeInput;
  childBranches: BrainVaultNodeInput[];
  osintTemplates: OsintDorkTemplate[];
}

/**
 * Builds the canonical Vault 1 root node + 7 auto-tagged child branches (§5.2)
 * using Obsidian-compatible YAML frontmatter and [[wikilinks]].
 */
export function buildCanonicalPropertyVaultTree(
  property: PropertyRecord,
  cachedSkipTrace?: { contacts: Array<{ name: string; role?: string; phone?: string; email?: string; source?: string }>; cachedAt: string }
): CanonicalPropertyVaultTree {
  const st = safeSlug(property.state).toUpperCase();
  const co = safeSlug(property.county);
  const caseSlug = safeSlug(property.probateCaseNumber);
  const apnSlug = safeSlug(property.apn);
  const rootSlug = `${caseSlug}-${apnSlug}`;
  const basePath = `vaults/properties/${st}/${co}/${rootSlug}`;
  const rootPath = `${basePath}/_index.md`;

  const childSpecs: Array<{
    file: string;
    title: string;
    summary: string;
    tags: string[];
    body: string;
  }> = [
    {
      file: 'court-minutes.md',
      title: 'Court Minutes & Clerk Updates',
      summary: `${property.courtMinutes?.length || 0} docket minute(s) indexed`,
      tags: ['probate', 'court-minutes', st.toLowerCase()],
      body: (property.courtMinutes || []).length
        ? (property.courtMinutes || []).map((m) => `- **${m.date}** — ${m.title}: ${m.description}`).join('\n')
        : 'No clerk minutes recorded yet.',
    },
    {
      file: 'docket-pdfs.md',
      title: 'Uploaded Docket PDFs & Docs',
      summary: `${property.docketDocuments?.length || 0} docket PDF(s) indexed`,
      tags: ['probate', 'docket-pdfs', st.toLowerCase()],
      body: (property.docketDocuments || []).length
        ? (property.docketDocuments || []).map((d) => `- **${d.title}** (${d.documentType}, \`${d.extractionMethod}\`, sha256: \`${d.sha256.slice(0, 12)}\`)`).join('\n')
        : 'No docket PDFs attached yet.',
    },
    {
      file: 'media.md',
      title: 'Images & Parcel Media',
      summary: `${(property.zillowData?.photos?.length || 0) + (property.redfinData?.photos?.length || 0)} media item(s)`,
      tags: ['probate', 'media', st.toLowerCase()],
      body: `Parcel gallery references stored for [[${rootPath}|${property.address}]].`,
    },
    {
      file: 'assessor-parcel.md',
      title: 'Direct County Case URL & Assessor Specs',
      summary: `APN ${property.apn || 'N/A'} · AVM $${Number(property.avmValue || 0).toLocaleString()}`,
      tags: ['probate', 'assessor', st.toLowerCase()],
      body: [
        `- **Case URL:** ${property.courtDocketUrl || property.countySearchUrl || 'Not linked'}`,
        `- **Assessed Value:** $${Number(property.assessorData?.assessedValue || 0).toLocaleString()}`,
        `- **Annual Taxes:** $${Number(property.assessorData?.annualTaxes || 0).toLocaleString()} (${property.assessorData?.taxYear || 'N/A'})`,
      ].join('\n'),
    },
    {
      file: 'delta-history.md',
      title: 'Delta Change History',
      summary: `${property.changeHistory?.length || 0} delta event(s) logged`,
      tags: ['probate', 'delta-history', st.toLowerCase()],
      body: (property.changeHistory || []).length
        ? (property.changeHistory || []).map((ev) => `- **${ev.detectedAt}** \`${ev.changeType}\`: ${ev.summary}`).join('\n')
        : 'No delta mutations recorded.',
    },
    {
      file: 'timing-signals.md',
      title: 'County Days-to-Letters & Substitution Signals',
      summary: `Status: ${property.status || 'active'} · Filing: ${property.filingDate || 'N/A'}`,
      tags: ['probate', 'timing', st.toLowerCase()],
      body: `- **Filing Date:** ${property.filingDate || 'N/A'}\n- **Status:** ${property.status || 'active'}\n- **Executor:** ${property.executorName || 'Pending appointment'}`,
    },
    {
      file: 'skip-trace-cache.md',
      title: 'Cached On-Demand Skip-Trace Contacts',
      summary: cachedSkipTrace ? `${cachedSkipTrace.contacts.length} cached contact(s)` : 'Awaiting on-demand trace',
      tags: ['probate', 'skip-trace-cache', st.toLowerCase()],
      body: cachedSkipTrace
        ? cachedSkipTrace.contacts.map((c) => `- **${c.name}** (${c.role || 'Contact'}) — ${c.phone || 'no phone'} / ${c.email || 'no email'} [${c.source || 'OSINT'}]`).join('\n')
        : 'Run on-demand trace to populate and permanently cache contacts on this node ($0 duplicate compute).',
    },
  ];

  const wikilinks = childSpecs.map((c) => `${basePath}/${c.file}`);

  const rootFrontmatter = buildYamlFrontmatter({
    vault: 'properties',
    propertyId: property.id,
    state: st,
    county: property.county,
    caseNumber: property.probateCaseNumber,
    apn: property.apn,
    status: property.status || 'active',
    avmValue: Number(property.avmValue || 0),
    tags: ['probate-root', st.toLowerCase(), co],
    children: wikilinks,
  });

  const rootMarkdownBody = [
    rootFrontmatter,
    `# ${property.address} (${property.probateCaseNumber})`,
    ...childSpecs.map((c) => `- [[${basePath}/${c.file}|${c.title}]] — ${c.summary}`),
  ].join('\n\n');

  const rootNode: BrainVaultNodeInput = {
    vaultScope: 'properties',
    propertyId: property.id,
    vaultPath: rootPath,
    slug: rootSlug,
    title: `${property.address} — Case #${property.probateCaseNumber}`,
    summary: `${property.county}, ${st} · APN ${property.apn} · ${property.status || 'active'}`,
    nodeType: 'property_root',
    stateCode: st,
    countyName: property.county,
    frontmatter: {
      propertyId: property.id,
      state: st,
      county: property.county,
      caseNumber: property.probateCaseNumber,
      apn: property.apn,
      status: property.status || 'active',
    },
    markdownBody: rootMarkdownBody,
    tags: ['probate-root', st.toLowerCase(), co],
    wikilinks,
    contentSha256: crypto.createHash('sha256').update(rootMarkdownBody).digest('hex'),
  };

  const childBranches: BrainVaultNodeInput[] = childSpecs.map((c) => {
    const childPath = `${basePath}/${c.file}`;
    const fm = buildYamlFrontmatter({
      vault: 'properties',
      parent: rootPath,
      propertyId: property.id,
      state: st,
      caseNumber: property.probateCaseNumber,
      tags: c.tags,
    });
    const markdownBody = `${fm}\n\n# ${c.title}\nParent: [[${rootPath}|${property.address}]]\n\n${c.body}`;
    return {
      vaultScope: 'properties',
      propertyId: property.id,
      vaultPath: childPath,
      slug: safeSlug(c.file.replace(/\.md$/, '')),
      title: `${c.title} (${property.probateCaseNumber})`,
      summary: c.summary,
      nodeType: 'property_branch',
      stateCode: st,
      countyName: property.county,
      frontmatter: {
        parent: rootPath,
        propertyId: property.id,
        caseNumber: property.probateCaseNumber,
        apn: property.apn,
      },
      markdownBody,
      tags: c.tags,
      wikilinks: [rootPath],
      contentSha256: crypto.createHash('sha256').update(markdownBody).digest('hex'),
    };
  });

  return {
    rootPath,
    rootNode,
    childBranches,
    osintTemplates: buildOsintDorkTemplates(property),
  };
}

/**
 * Local zero-AI BM25/TF-IDF search over vault nodes (§5.2).
 */
export function searchVaultNodesBm25(
  nodes: BrainVaultNodeInput[],
  query: string,
  limit = 20
): Array<{ node: BrainVaultNodeInput; score: number }> {
  const terms = (query || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);
  if (terms.length === 0 || nodes.length === 0) return [];

  const docs = nodes.map((node) => {
    const text = `${node.title} ${node.summary || ''} ${node.markdownBody} ${(node.tags || []).join(' ')}`.toLowerCase();
    const tokens = text.split(/[^a-z0-9]+/).filter(Boolean);
    const tf = new Map<string, number>();
    for (const tok of tokens) tf.set(tok, (tf.get(tok) || 0) + 1);
    return { node, tf, len: Math.max(1, tokens.length) };
  });

  const avgdl = docs.reduce((s, d) => s + d.len, 0) / docs.length;
  const k1 = 1.2;
  const b = 0.75;

  const scored: Array<{ node: BrainVaultNodeInput; score: number }> = [];
  for (const doc of docs) {
    let score = 0;
    for (const term of terms) {
      const df = docs.filter((d) => (d.tf.get(term) || 0) > 0).length;
      if (df === 0) continue;
      const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
      const freq = doc.tf.get(term) || 0;
      if (freq > 0) {
        score += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + (b * doc.len) / avgdl)));
      }
    }
    if (score > 0) {
      scored.push({ node: doc.node, score: Number(score.toFixed(4)) });
    }
  }
  return scored.sort((a, bItem) => bItem.score - a.score).slice(0, limit);
}

export interface VaultLintReport {
  totalNodes: number;
  byScope: Record<VaultScope, number>;
  brokenWikilinks: Array<{ sourcePath: string; targetPath: string }>;
  missingRequiredFields: Array<{ vaultPath: string; missing: string[] }>;
  soldPruneCandidates: string[];
  reenteredRestored: string[];
}

/**
 * Autonomous programmatic vault_lint custodian (§5.2, $0 AI cost).
 */
export function runVaultLint(nodes: BrainVaultNodeInput[]): VaultLintReport {
  const pathSet = new Set(nodes.map((n) => n.vaultPath));
  const byScope: Record<VaultScope, number> = {
    properties: 0,
    users: 0,
    affiliates: 0,
    admin: 0,
    maps: 0,
  };
  const brokenWikilinks: VaultLintReport['brokenWikilinks'] = [];
  const missingRequiredFields: VaultLintReport['missingRequiredFields'] = [];
  const soldPruneCandidates: string[] = [];
  const reenteredRestored: string[] = [];

  for (const node of nodes) {
    if (node.vaultScope in byScope) {
      byScope[node.vaultScope as VaultScope] += 1;
    }
    for (const target of node.wikilinks || []) {
      if (!pathSet.has(target)) {
        brokenWikilinks.push({ sourcePath: node.vaultPath, targetPath: target });
      }
    }
    if (node.vaultScope === 'properties' && node.vaultPath.endsWith('/_index.md')) {
      const fm = node.frontmatter || {};
      const missing: string[] = [];
      if (!fm.caseNumber) missing.push('caseNumber');
      if (!fm.apn) missing.push('apn');
      if (!fm.state) missing.push('state');
      if (missing.length > 0) missingRequiredFields.push({ vaultPath: node.vaultPath, missing });
      if (fm.status === 'purged_sold' || fm.status === 'no_longer_available') {
        soldPruneCandidates.push(node.vaultPath);
      } else if (fm.status === 'reentered_probate') {
        reenteredRestored.push(node.vaultPath);
      }
    }
  }

  return {
    totalNodes: nodes.length,
    byScope,
    brokenWikilinks,
    missingRequiredFields,
    soldPruneCandidates,
    reenteredRestored,
  };
}
