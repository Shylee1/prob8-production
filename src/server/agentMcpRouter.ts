import express, { type Request, type Response, type Router } from 'express';
import { calculateUnderwriting, type UnderwritingInputs } from '../utils/underwriting.ts';
import { US_MARKET_ANCHORS } from '../utils/geoLookup.ts';
import { TOTAL_US_COUNTIES } from '../utils/courthouseSync.ts';
import { getPublicPricingSnapshot } from '../utils/billingLedgerEngine.ts';
import type { Prob8PersistenceStore } from './persistenceStore.ts';
import type { SecurityAndAuditEngine } from './securityEngine.ts';

export interface AgentMcpDeps {
  appVersion: string;
  persistenceStore: Prob8PersistenceStore;
  securityEngine: SecurityAndAuditEngine;
  getVerifiedSession: (req: Request) => Promise<{ userId: string; email: string; role: string } | null>;
  isVerifiedFounderAdmin: (req: Request) => Promise<boolean>;
}

const MCP_TOOLS = [
  {
    name: 'get_public_pricing',
    description: 'Returns live Prob8 Free and Pro tier pricing, early-adopter slot availability out of 1,000, and annual savings.',
    scope: 'public',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_counties_summary',
    description: 'Returns nationwide coverage metadata across all 3,143 US counties and top probate market anchors.',
    scope: 'read:properties',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'search_probate_properties',
    description: 'Search indexed probate parcels by state or city (authenticated users only).',
    scope: 'read:properties',
    inputSchema: {
      type: 'object',
      properties: {
        state: { type: 'string', description: '2-letter US state code (e.g., OH, TX, FL)' },
        city: { type: 'string', description: 'City name filter' },
        limit: { type: 'number', description: 'Maximum results (1-50)' },
      },
    },
  },
  {
    name: 'underwrite_deal',
    description: 'Execute server-side multi-strategy real estate underwriting math.',
    scope: 'read:properties',
    inputSchema: {
      type: 'object',
      required: ['inputs'],
      properties: {
        inputs: { type: 'object', description: 'Prob8 UnderwritingInputs payload' },
      },
    },
  },
  {
    name: 'get_admin_status',
    description: 'Inspect founder admin telemetry counts, unresolved error telemetry, and staged affiliate payout batches.',
    scope: 'admin:read',
    inputSchema: { type: 'object', properties: {} },
  },
];

export function buildMcpManifest(origin: string, appVersion: string) {
  return {
    schema_version: '2025-03-26',
    name: 'prob8-mcp-bridge',
    version: appVersion,
    description:
      'Scoped, authenticated Model Context Protocol (MCP) bridge for Prob8 nationwide probate real estate intelligence and founder admin observability.',
    endpoint: `${origin}/api/mcp`,
    openapi_spec: `${origin}/api/openapi.json`,
    authentication: {
      type: 'bearer_or_session',
      scopes: ['read:properties', 'read:pipeline', 'admin:read'],
    },
    tools: MCP_TOOLS,
  };
}

export function buildOpenApiSpec(origin: string, appVersion: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Prob8 Platform API',
      version: appVersion,
      description:
        'Nationwide 3,143-county probate real estate intelligence, BFF underwriting engine, autonomous pricing hook, and scoped MCP tool execution.',
    },
    servers: [{ url: origin }],
    paths: {
      '/api/version': {
        get: {
          summary: 'Get live Prob8 application semantic version and build metadata',
          responses: { '200': { description: 'Version metadata' } },
        },
      },
      '/api/public/pricing': {
        get: {
          summary: 'Get autonomous tier pricing and remaining early-adopter slots',
          responses: { '200': { description: 'Public pricing snapshot' } },
        },
      },
      '/api/health/ready': {
        get: {
          summary: 'Readiness probe including database and seed check',
          responses: { '200': { description: 'Service ready' } },
        },
      },
      '/api/public/contact': {
        post: {
          summary: 'Submit public support or enterprise inquiry',
          responses: { '201': { description: 'Inquiry logged' } },
        },
      },
      '/api/mcp': {
        get: {
          summary: 'Inspect available MCP tools (authenticated)',
          responses: { '200': { description: 'MCP tool list' }, '401': { description: 'Unauthorized' } },
        },
        post: {
          summary: 'Execute scoped MCP JSON-RPC tool call (authenticated)',
          responses: { '200': { description: 'Tool execution result' }, '401': { description: 'Unauthorized' } },
        },
      },
    },
  };
}

export function createAgentMcpRouter(deps: AgentMcpDeps): Router {
  const router = express.Router();

  router.get('/.well-known/mcp.json', (req: Request, res: Response) => {
    const origin = `${req.protocol}://${req.get('host') || 'prob8.app'}`;
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.json(buildMcpManifest(origin, deps.appVersion));
  });

  router.get('/api/openapi.json', (req: Request, res: Response) => {
    const origin = `${req.protocol}://${req.get('host') || 'prob8.app'}`;
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json(buildOpenApiSpec(origin, deps.appVersion));
  });

  router.get('/api/mcp', async (req: Request, res: Response) => {
    const session = await deps.getVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'Authentication required for MCP bridge.' });
      return;
    }
    const isAdmin = await deps.isVerifiedFounderAdmin(req);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.json({
      ok: true,
      version: deps.appVersion,
      actor: session.email,
      tools: MCP_TOOLS.filter((t) => t.scope !== 'admin:read' || isAdmin),
    });
  });

  router.post('/api/mcp', async (req: Request, res: Response) => {
    const session = await deps.getVerifiedSession(req);
    if (!session) {
      res.status(401).json({ ok: false, error: 'Authentication required for MCP execution.' });
      return;
    }
    const { tool, arguments: args = {} } = (req.body || {}) as {
      tool?: string;
      arguments?: Record<string, unknown>;
    };
    const isAdmin = await deps.isVerifiedFounderAdmin(req);

    deps.securityEngine.appendAuditLog({
      actorEmail: session.email,
      actorRole: isAdmin ? 'founder_admin' : 'member',
      action: 'mcp.tool_called',
      resourceType: 'mcp_bridge',
      resourceId: tool || 'unknown',
      ipAddress: String(req.headers['x-forwarded-for'] || req.ip || '127.0.0.1').split(',')[0].trim(),
      details: { tool: tool || 'unknown' },
    });

    if (tool === 'get_public_pricing') {
      const paidCount = await deps.persistenceStore.getActivePaidSubscriberCount();
      res.json({ ok: true, result: getPublicPricingSnapshot(paidCount) });
      return;
    }

    if (tool === 'list_counties_summary') {
      res.json({
        ok: true,
        result: {
          totalCountiesCovered: TOTAL_US_COUNTIES,
          jurisdictions: 51,
          topMarkets: US_MARKET_ANCHORS.slice(0, 12),
        },
      });
      return;
    }

    if (tool === 'search_probate_properties') {
      const stateFilter = typeof args.state === 'string' ? args.state.trim().toUpperCase() : '';
      const cityFilter = typeof args.city === 'string' ? args.city.trim().toLowerCase() : '';
      const limit = Math.min(50, Math.max(1, Number(args.limit || 20)));
      const all = await deps.persistenceStore.getAllProperties();
      const filtered = all
        .filter((p) => (!stateFilter || p.state === stateFilter) && (!cityFilter || p.city.toLowerCase().includes(cityFilter)))
        .slice(0, limit)
        .map((p) => ({
          id: p.id,
          address: p.address,
          city: p.city,
          state: p.state,
          county: p.county,
          status: p.status,
          avmValue: p.avmValue,
          equityPct: p.equityPct,
          probateCaseNumber: p.probateCaseNumber,
        }));
      res.json({ ok: true, result: { count: filtered.length, items: filtered } });
      return;
    }

    if (tool === 'underwrite_deal') {
      if (!args.inputs || typeof args.inputs !== 'object') {
        res.status(400).json({ ok: false, error: 'inputs object is required.' });
        return;
      }
      res.json({ ok: true, result: calculateUnderwriting(args.inputs as UnderwritingInputs) });
      return;
    }

    if (tool === 'get_admin_status') {
      if (!isAdmin) {
        res.status(403).json({ ok: false, error: 'Founder admin role required for admin:read tool.' });
        return;
      }
      const [errors, batches, users] = await Promise.all([
        deps.securityEngine.getErrorTelemetry(50),
        deps.persistenceStore.getStagedBatches(),
        deps.persistenceStore.getUsers(),
      ]);
      res.json({
        ok: true,
        result: {
          unresolvedErrors: errors.filter((e) => !e.resolved).length,
          stagedBatchesAwaitingApproval: batches.filter((b) => b.status === 'awaiting_approval').length,
          totalUsers: users.length,
        },
      });
      return;
    }

    res.status(404).json({ ok: false, error: `Unknown MCP tool: ${tool || 'none'}` });
  });

  return router;
}
