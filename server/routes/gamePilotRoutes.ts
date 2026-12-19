import type { Express, NextFunction, Request, Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../src/middleware/auth.ts';
import { isOwnerAdminEmail, verifyFirebaseBearerUser } from '../contactStore.ts';
import {
  assertFairPlaySafePrompt,
  connectGamePilotSession,
  createAutomationPlanForGame,
  disconnectGamePilotSession,
  GAMEPILOT_CATALOG,
  GAMEPILOT_MODES,
  getOrCreateUserGamePilotSession,
  isValidGameId,
  isValidModeId,
  normalizeAndStoreTelemetry,
  recordPracticeSessionEntry,
  runGamePilotCoachAnalysis,
  updateAutomationPlanStepOrStop,
  verifyGamePilotGsiToken,
  type GamePilotIntegrationMethod,
} from '../gamePilotService.ts';
import { getEffectiveUserSubscription } from '../ownerBackendStore.ts';
import { isVerifiedFounderCodeRequest } from '../ownerTwoFactor.ts';
import { getVerifiedPlayEntitlement } from '../playBillingService.ts';
import { createRateLimiter } from '../rateLimiter.ts';

export function mountGamePilotRoutes(app: Express): void {
  const gamePilotLimiter = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 60,
    label: 'ApexNova GamePilot',
  });

  const evaluateGamePilotAccess = (
    req: Request,
    authUser: { uid: string; email?: string | null } | null
  ) => {
    const isFounder = isVerifiedFounderCodeRequest({
      cookie: req.headers.cookie,
      founderTokenHeader:
        typeof req.headers['x-apex-founder-token'] === 'string'
          ? req.headers['x-apex-founder-token']
          : undefined,
    });
    const isOwner = Boolean(authUser?.email && isOwnerAdminEmail(authUser.email));
    if (isOwner || isFounder) {
      return {
        entitled: true,
        tier: 'sovereign' as const,
        source: isOwner ? 'owner_admin' : 'founder_code',
        reason: isOwner ? 'Owner Sovereign access' : 'Founder access unlocked',
        expiresAt: null as string | null,
      };
    }
    if (!authUser) {
      return {
        entitled: false,
        tier: 'free' as const,
        source: 'guest',
        reason:
          'Sign in and activate an eligible paid ApexNova subscription (Starter or higher) to unlock ApexNova GamePilot.',
        expiresAt: null as string | null,
      };
    }
    const playEntitlement = getVerifiedPlayEntitlement(authUser.uid);
    const sub = getEffectiveUserSubscription({
      uid: authUser.uid,
      email: authUser.email,
      playEntitlement,
    });
    const entitled = Boolean(sub.isActive && sub.tier !== 'free');
    return {
      entitled,
      tier: sub.tier,
      source: sub.source,
      reason: entitled
        ? `${sub.planName || sub.tier.toUpperCase()} active`
        : 'ApexNova GamePilot requires an active paid subscription (Starter, Plus, Pro, Ultra, or Sovereign).',
      expiresAt: sub.expiresAt,
    };
  };

  const requireGamePilotEntitlement = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    const access = evaluateGamePilotAccess(req, req.user || null);
    if (!access.entitled) {
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(403).json({
        ok: false,
        code: 'SUBSCRIPTION_REQUIRED',
        error: access.reason,
        access,
      });
    }
    return next();
  };

  app.get('/api/gamepilot/catalog', gamePilotLimiter, async (req, res) => {
    try {
      const authUser = await verifyFirebaseBearerUser(req.headers.authorization).catch(() => null);
      const access = evaluateGamePilotAccess(req, authUser);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({
        ok: true,
        tagline: 'Your AI. Your Game. Your Winning Strategy.',
        catalog: GAMEPILOT_CATALOG,
        modes: GAMEPILOT_MODES,
        access,
      });
    } catch {
      return res.status(500).json({ ok: false, error: 'Unable to load GamePilot catalog.' });
    }
  });

  app.get(
    '/api/gamepilot/session',
    gamePilotLimiter,
    requireAuth,
    requireGamePilotEntitlement,
    (req: AuthenticatedRequest, res) => {
      const actor = req.user!;
      const access = evaluateGamePilotAccess(req, actor);
      const session = getOrCreateUserGamePilotSession(actor.uid);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, session, access });
    }
  );

  app.post(
    '/api/gamepilot/connect',
    gamePilotLimiter,
    requireAuth,
    requireGamePilotEntitlement,
    (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        if (!isValidGameId(body.gameId)) {
          return res.status(400).json({
            ok: false,
            error: 'Unsupported game selected. Only supported GamePilot adapters can be connected.',
          });
        }
        const catalogEntry = GAMEPILOT_CATALOG.find((g) => g.id === body.gameId)!;
        const requestedMethod = String(
          body.integrationMethod || catalogEntry.integrations[0]?.method || 'official_api'
        ) as GamePilotIntegrationMethod;
        const allowedMethod = catalogEntry.integrations.some((i) => i.method === requestedMethod)
          ? requestedMethod
          : catalogEntry.integrations[0].method;
        const mode = isValidModeId(body.mode) ? body.mode : 'victory_coach';

        const session = connectGamePilotSession({
          uid: actor.uid,
          gameId: body.gameId,
          integrationMethod: allowedMethod,
          mode,
        });
        res.setHeader('Cache-Control', 'private, no-store');
        return res.json({ ok: true, session });
      } catch (err) {
        return res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to connect GamePilot adapter.',
        });
      }
    }
  );

  app.post(
    '/api/gamepilot/disconnect',
    gamePilotLimiter,
    requireAuth,
    requireGamePilotEntitlement,
    (req: AuthenticatedRequest, res) => {
      const actor = req.user!;
      const session = disconnectGamePilotSession(actor.uid);
      res.setHeader('Cache-Control', 'private, no-store');
      return res.json({ ok: true, session });
    }
  );

  app.post(
    '/api/gamepilot/telemetry',
    gamePilotLimiter,
    requireAuth,
    requireGamePilotEntitlement,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const session = getOrCreateUserGamePilotSession(actor.uid);
        const gameId = isValidGameId(body.gameId) ? body.gameId : session.gameId;
        if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
          return res.status(400).json({ ok: false, error: 'Telemetry payload must be a JSON object.' });
        }
        const normalized = await normalizeAndStoreTelemetry({
          uid: actor.uid,
          gameId,
          payload: body.payload as Record<string, unknown>,
          sourceLabel:
            typeof body.sourceLabel === 'string'
              ? body.sourceLabel.slice(0, 80)
              : 'Live Client / Telemetry Input',
        });
        res.setHeader('Cache-Control', 'private, no-store');
        return res.json({ ok: true, telemetry: normalized });
      } catch (err) {
        return res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to process game telemetry.',
        });
      }
    }
  );

  app.post('/api/gamepilot/telemetry/gsi', gamePilotLimiter, async (req, res) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const uid = String(body.uid || req.query.uid || '').trim();
      const authObj = (body.auth && typeof body.auth === 'object' ? body.auth : {}) as Record<string, unknown>;
      const token = String(body.token || authObj.token || req.headers['x-gamepilot-token'] || '').trim();
      if (!uid || !token || !verifyGamePilotGsiToken(uid, token)) {
        return res.status(401).json({ ok: false, error: 'Invalid or missing GamePilot GSI webhook token.' });
      }
      const playEntitlement = getVerifiedPlayEntitlement(uid);
      const sub = getEffectiveUserSubscription({ uid, playEntitlement });
      if (!sub.isActive || sub.tier === 'free') {
        return res.status(403).json({
          ok: false,
          code: 'SUBSCRIPTION_REQUIRED',
          error: 'Active paid GamePilot subscription required for GSI webhook ingestion.',
        });
      }
      const session = getOrCreateUserGamePilotSession(uid);
      const targetGameId = isValidGameId(body.gameId)
        ? body.gameId
        : body.hero || body.map
          ? 'dota2'
          : session.gameId;
      const normalized = await normalizeAndStoreTelemetry({
        uid,
        gameId: targetGameId,
        payload: body,
        sourceLabel: 'HTTP GSI Webhook',
      });
      return res.json({ ok: true, telemetry: normalized });
    } catch {
      return res.status(500).json({ ok: false, error: 'GSI telemetry ingestion error.' });
    }
  });

  app.post(
    '/api/gamepilot/analyze',
    gamePilotLimiter,
    requireAuth,
    requireGamePilotEntitlement,
    async (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const session = getOrCreateUserGamePilotSession(actor.uid);
        const gameId = isValidGameId(body.gameId) ? body.gameId : session.gameId;
        const mode = isValidModeId(body.mode) ? body.mode : session.mode;
        const prompt = String(body.prompt || '').slice(0, 2200);
        const safety = assertFairPlaySafePrompt(prompt);
        if (!safety.safe) {
          return res.status(400).json({ ok: false, error: safety.reason, code: 'FAIR_PLAY_BLOCKED' });
        }

        const screenshotBase64 =
          typeof body.screenshotBase64 === 'string'
            ? body.screenshotBase64.replace(/^data:[^;]+;base64,/, '')
            : undefined;
        if (screenshotBase64 && screenshotBase64.length > 2_500_000) {
          return res.status(400).json({ ok: false, error: 'Captured frame exceeds 1.8 MB limit.' });
        }
        const screenshotMime =
          typeof body.screenshotMime === 'string' && /^image\/(png|jpeg|webp)$/i.test(body.screenshotMime)
            ? body.screenshotMime
            : 'image/jpeg';

        const access = evaluateGamePilotAccess(req, actor);
        const result = await runGamePilotCoachAnalysis({
          uid: actor.uid,
          gameId,
          mode,
          prompt,
          screenshotBase64,
          screenshotMime,
          isFounder: access.tier === 'sovereign',
        });

        res.setHeader('Cache-Control', 'private, no-store');
        return res.json({
          ok: true,
          ...result,
          session: getOrCreateUserGamePilotSession(actor.uid),
        });
      } catch (err) {
        return res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'GamePilot analysis failed.',
        });
      }
    }
  );

  app.post(
    '/api/gamepilot/practice/session',
    gamePilotLimiter,
    requireAuth,
    requireGamePilotEntitlement,
    (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const session = getOrCreateUserGamePilotSession(actor.uid);
        const gameId = isValidGameId(body.gameId) ? body.gameId : session.gameId;
        const entry = recordPracticeSessionEntry({
          uid: actor.uid,
          gameId,
          drillTopic: String(body.drillTopic || 'Tactical Review'),
          score: Number(body.score ?? 75),
          strengths: String(body.strengths || ''),
          focusNext: String(body.focusNext || ''),
        });
        return res.json({
          ok: true,
          entry,
          practiceHistory: getOrCreateUserGamePilotSession(actor.uid).practiceHistory,
        });
      } catch {
        return res.status(500).json({ ok: false, error: 'Unable to record practice session.' });
      }
    }
  );

  app.post(
    '/api/gamepilot/automation/plan',
    gamePilotLimiter,
    requireAuth,
    requireGamePilotEntitlement,
    (req: AuthenticatedRequest, res) => {
      try {
        const actor = req.user!;
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const session = getOrCreateUserGamePilotSession(actor.uid);
        const gameId = isValidGameId(body.gameId) ? body.gameId : session.gameId;
        const goal = String(body.goal || '').slice(0, 220);
        const safety = assertFairPlaySafePrompt(goal);
        if (!safety.safe) {
          return res.status(400).json({ ok: false, error: safety.reason, code: 'FAIR_PLAY_BLOCKED' });
        }
        const plan = createAutomationPlanForGame({
          uid: actor.uid,
          gameId,
          goal,
        });
        return res.json({ ok: true, plan });
      } catch (err) {
        return res.status(400).json({
          ok: false,
          error: err instanceof Error ? err.message : 'Automation plan unavailable for this game.',
        });
      }
    }
  );

  app.post(
    '/api/gamepilot/automation/action',
    gamePilotLimiter,
    requireAuth,
    requireGamePilotEntitlement,
    (req: AuthenticatedRequest, res) => {
      const actor = req.user!;
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const action = String(body.action || '') as 'approve_step' | 'approve_all' | 'emergency_stop';
      if (!['approve_step', 'approve_all', 'emergency_stop'].includes(action)) {
        return res.status(400).json({ ok: false, error: 'Invalid automation control action.' });
      }
      const plan = updateAutomationPlanStepOrStop({
        uid: actor.uid,
        action,
        stepIndex: typeof body.stepIndex === 'number' ? body.stepIndex : undefined,
      });
      return res.json({ ok: true, plan });
    }
  );
}
