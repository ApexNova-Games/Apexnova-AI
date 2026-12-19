import type { Express, RequestHandler } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../../src/middleware/auth.ts';
import {
  deletePushSubscription,
  upsertPushSubscription,
} from '../../src/db/repository.ts';
import {
  getVapidPublicKey,
  getVapidStatus,
  sendWebPushToUsers,
} from '../pushService.ts';

export function mountPushRoutes(
  app: Express,
  deps: { socialLimiter: RequestHandler }
): void {
  const { socialLimiter } = deps;

  app.get('/api/push/vapid-public-key', (_req, res) => {
    return res.json({ ok: true, publicKey: getVapidPublicKey() });
  });

  app.get('/api/push/vapid-status', (_req, res) => {
    return res.json({ ok: true, ...getVapidStatus() });
  });

  app.post('/api/push/subscribe', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const sub = (req.body?.subscription && typeof req.body.subscription === 'object'
        ? req.body.subscription
        : req.body) as Record<string, unknown>;
      const keys = (sub?.keys && typeof sub.keys === 'object' ? sub.keys : {}) as Record<string, unknown>;
      const saved = await upsertPushSubscription({
        userUid: actor.uid,
        endpoint: String(sub?.endpoint || ''),
        p256dh: String(keys?.p256dh || ''),
        auth: String(keys?.auth || ''),
        deviceLabel: typeof req.body?.deviceLabel === 'string' ? req.body.deviceLabel : 'Phone / Browser',
      });
      return res.status(201).json({ ok: true, subscriptionId: saved.id });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not register push device.',
      });
    }
  });

  app.delete('/api/push/subscribe', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const endpoint = String(req.body?.endpoint || '');
      if (endpoint) {
        await deletePushSubscription(endpoint, req.user!.uid);
      }
      return res.json({ ok: true });
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Could not unsubscribe push device.',
      });
    }
  });

  app.post('/api/push/test', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const stats = await sendWebPushToUsers(
        [actor.uid],
        {
          kind: 'test',
          title: '✨ APEXNOVA Phone Alerts Active!',
          body: 'You will now receive instant dings, call ringtones, DM notifications, and announcements right on your phone.',
          url: '/app',
          tag: 'apex-push-test',
          vibrate: [160, 60, 160],
        },
        'high'
      );
      return res.json({ ok: true, ...stats });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not send test push.',
      });
    }
  });

  app.post('/api/push/ai-ready', socialLimiter, requireAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const actor = req.user!;
      const title = String(req.body?.title || '✨ ApexNova AI Answered!').slice(0, 100);
      const preview = String(req.body?.preview || 'Your AI response or build is ready to view.').slice(0, 180);
      const stats = await sendWebPushToUsers(
        [actor.uid],
        {
          kind: 'ai_reply',
          title,
          body: preview,
          url: '/app',
          tag: 'apex-ai-reply',
          vibrate: [140, 60, 140],
        },
        'high'
      );
      return res.json({ ok: true, ...stats });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Could not send AI reply alert.',
      });
    }
  });
}
