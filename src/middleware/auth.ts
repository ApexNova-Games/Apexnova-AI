import type { Request, Response, NextFunction } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  isOwnerAdminEmail,
  verifyFirebaseBearerUser,
  verifyOwnerBearerTokenWithEmail,
} from '../../server/contactStore.ts';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  displayName: string;
  isOwnerAdmin: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}

export async function verifyBearerIdentity(
  req: Request
): Promise<AuthenticatedUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  const headerDisplayName =
    typeof req.headers['x-apex-display-name'] === 'string' &&
    req.headers['x-apex-display-name'].trim().length > 0
      ? req.headers['x-apex-display-name'].trim().slice(0, 80)
      : '';

  // Primary verification via firebase-admin SDK
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || '').toLowerCase();
    return {
      uid: decoded.uid,
      email,
      displayName:
        headerDisplayName ||
        (typeof decoded.name === 'string' && decoded.name.trim()) ||
        (email ? email.split('@')[0] : 'APEXNOVA Explorer'),
      isOwnerAdmin: Boolean(email && isOwnerAdminEmail(email)),
    };
  } catch {
    // Fallback to RS256 JWKS verification (works without ADC credentials in self-hosted/exported environments)
    const fallbackUser = await verifyFirebaseBearerUser(authHeader);
    if (!fallbackUser) return null;
    const ownerEmail = await verifyOwnerBearerTokenWithEmail(authHeader);
    return {
      uid: fallbackUser.uid,
      email: fallbackUser.email,
      displayName:
        headerDisplayName ||
        (fallbackUser.email ? fallbackUser.email.split('@')[0] : 'APEXNOVA Explorer'),
      isOwnerAdmin: Boolean(ownerEmail && isOwnerAdminEmail(ownerEmail)),
    };
  }
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const identity = await verifyBearerIdentity(req);
  if (!identity) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  req.user = identity;
  return next();
}

export async function requireOwnerAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const identity = await verifyBearerIdentity(req);
  if (!identity) {
    return res.status(401).json({ error: 'Owner authentication required.' });
  }
  if (!identity.isOwnerAdmin) {
    return res.status(403).json({ error: 'Forbidden: Owner privileges required.' });
  }
  req.user = identity;
  return next();
}
