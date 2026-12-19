import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { findMatchingBuyBoxes, matchesBuyBoxFilters } from '../utils/buyBoxMatcher.ts';
import { buildLocalizedLoiTemplate, getCountyResourcesForProperty } from '../utils/countyResources.ts';
import { calculateMotivationScore } from '../utils/motivationScore.ts';
import {
  calculateAffiliateCommission,
  calculateCheckoutTotals,
  validatePromoCode,
} from '../utils/paymentAdapter.ts';
import { optimizeFieldRouteOrder } from '../utils/routeOptimizer.ts';
import { calculateUnderwriting, type UnderwritingInputs } from '../utils/underwriting.ts';
import type {
  BuyBox,
  BuyBoxFilters,
  FieldRouteStop,
  PaymentProcessorId,
  PromoCode,
  PropertyRecord,
  SubscriptionTier,
} from '../types.ts';

export interface EngineRouteAuthHelpers {
  requireSession: (req: Request, res: Response) => Promise<{ userId: string; email: string; role: string } | null>;
}

/**
 * Authenticated BFF Thin-Client Engine Router (§2.5).
 * Moves proprietary underwriting, scoring, Buy-Box matching, route optimization,
 * LOI generation, county directory lookups, and payout math strictly server-side.
 */
export function createEngineRouter(auth: EngineRouteAuthHelpers): Router {
  const router = express.Router();

  router.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  router.post('/underwriting', async (req: Request, res: Response) => {
    const session = await auth.requireSession(req, res);
    if (!session) return;
    const inputs = req.body?.inputs as UnderwritingInputs | undefined;
    if (!inputs || typeof inputs !== 'object') {
      res.status(400).json({ ok: false, error: 'Missing underwriting inputs payload.' });
      return;
    }
    res.json({ ok: true, result: calculateUnderwriting(inputs) });
  });

  router.post('/motivation-score', async (req: Request, res: Response) => {
    const session = await auth.requireSession(req, res);
    if (!session) return;
    if (Array.isArray(req.body?.properties)) {
      const items = req.body.properties as PropertyRecord[];
      const scores: Record<string, ReturnType<typeof calculateMotivationScore>> = {};
      for (const prop of items.slice(0, 250)) {
        if (prop && typeof prop.id === 'string') {
          scores[prop.id] = calculateMotivationScore(prop);
        }
      }
      res.json({ ok: true, scores });
      return;
    }
    const property = req.body?.property as PropertyRecord | undefined;
    if (!property || typeof property !== 'object') {
      res.status(400).json({ ok: false, error: 'Missing property payload.' });
      return;
    }
    res.json({ ok: true, result: calculateMotivationScore(property) });
  });

  router.post('/buy-box-match', async (req: Request, res: Response) => {
    const session = await auth.requireSession(req, res);
    if (!session) return;
    const { property, filters, buyBoxes, properties } = (req.body || {}) as {
      property?: PropertyRecord;
      filters?: BuyBoxFilters;
      buyBoxes?: BuyBox[];
      properties?: PropertyRecord[];
    };

    if (Array.isArray(properties) && filters) {
      const matchedIds = properties
        .filter((p) => matchesBuyBoxFilters(p, filters))
        .map((p) => p.id);
      res.json({ ok: true, matchedIds, matchCount: matchedIds.length });
      return;
    }

    if (property && Array.isArray(buyBoxes)) {
      const matchingBoxes = findMatchingBuyBoxes(property, buyBoxes);
      res.json({ ok: true, matchingBoxIds: matchingBoxes.map((b) => b.id), matchingBoxes });
      return;
    }

    if (property && filters) {
      res.json({ ok: true, matches: matchesBuyBoxFilters(property, filters) });
      return;
    }

    res.status(400).json({ ok: false, error: 'Provide property + filters/buyBoxes or properties + filters.' });
  });

  router.post('/route-optimize', async (req: Request, res: Response) => {
    const session = await auth.requireSession(req, res);
    if (!session) return;
    const stops = req.body?.stops as FieldRouteStop[] | undefined;
    const startCoords = req.body?.startCoords as { lat: number; lng: number } | undefined;
    if (!Array.isArray(stops)) {
      res.status(400).json({ ok: false, error: 'stops array is required.' });
      return;
    }
    res.json({ ok: true, ...optimizeFieldRouteOrder(stops, startCoords) });
  });

  router.post('/county-resources', async (req: Request, res: Response) => {
    const session = await auth.requireSession(req, res);
    if (!session) return;
    const property = req.body?.property as PropertyRecord | undefined;
    if (!property || typeof property !== 'object') {
      res.status(400).json({ ok: false, error: 'property object is required.' });
      return;
    }
    res.json({ ok: true, resources: getCountyResourcesForProperty(property) });
  });

  router.post('/loi-template', async (req: Request, res: Response) => {
    const session = await auth.requireSession(req, res);
    if (!session) return;
    const {
      property,
      offerPrice,
      earnestMoney,
      closingDays,
      homeState,
      isCashTransaction,
      isEntityOrTrustBuyer,
      isAssignableOrWholesale,
    } = (req.body || {}) as {
      property?: PropertyRecord;
      offerPrice?: number;
      earnestMoney?: number;
      closingDays?: number;
      homeState?: string;
      isCashTransaction?: boolean;
      isEntityOrTrustBuyer?: boolean;
      isAssignableOrWholesale?: boolean;
    };
    if (!property || typeof property !== 'object') {
      res.status(400).json({ ok: false, error: 'property object is required.' });
      return;
    }
    const text = buildLocalizedLoiTemplate(
      property,
      Number(offerPrice || 0),
      earnestMoney !== undefined ? Number(earnestMoney) : 2500,
      Number(closingDays || 21),
      {
        homeState,
        isCashTransaction,
        isEntityOrTrustBuyer,
        isAssignableOrWholesale,
      }
    );
    res.json({ ok: true, template: text });
  });

  router.post('/payout-calc', async (req: Request, res: Response) => {
    const session = await auth.requireSession(req, res);
    if (!session) return;
    const body = (req.body || {}) as {
      mode?: 'checkout' | 'affiliate';
      plan?: Exclude<SubscriptionTier, 'free'>;
      processor?: PaymentProcessorId;
      discountPct?: number;
      isTrial?: boolean;
      activeProCount?: number;
      lifetimeCount?: number;
      code?: string;
      promoCodes?: PromoCode[];
    };

    if (body.mode === 'affiliate') {
      const commission = calculateAffiliateCommission(
        Number(body.activeProCount || 0),
        Number(body.lifetimeCount || 0)
      );
      res.json({ ok: true, commission });
      return;
    }

    const plan = body.plan === 'vip_lifetime' ? 'vip_lifetime' : 'pro';
    let discountPct = body.discountPct ?? 0;
    let isTrial = Boolean(body.isTrial);
    if (body.code && Array.isArray(body.promoCodes)) {
      const check = validatePromoCode(body.code, body.promoCodes);
      if (check.ok) {
        discountPct = check.discountPct;
        if (check.freeTrialDays > 0) isTrial = true;
      }
    }
    res.json({
      ok: true,
      totals: calculateCheckoutTotals({
        plan,
        processor: body.processor || 'paypal_ppcp',
        discountPct,
        isTrial,
      }),
    });
  });

  return router;
}
