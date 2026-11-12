import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from '@prisma/client';
import prisma from '../config/database';
import { can, type Permission } from '../lib/permissions';
import { HttpError, forbidden } from '../lib/http';

export interface AuthUser {
  id: string;
  role: Role;
  memberProfileId?: string;
  staffProfileId?: string;
  trainerId?: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const ACCESS_SECRET = () => process.env.JWT_SECRET || 'dev-access-secret';
const REFRESH_SECRET = () => process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret';
const isProd = () => process.env.NODE_ENV === 'production';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

export const issueTokens = (res: Response, userId: string) => {
  const access = jwt.sign({ sub: userId }, ACCESS_SECRET(), { expiresIn: '15m' });
  const refresh = jwt.sign({ sub: userId }, REFRESH_SECRET(), { expiresIn: '7d' });
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: isProd() };
  res.cookie(ACCESS_COOKIE, access, { ...base, maxAge: 15 * 60 * 1000 });
  res.cookie(REFRESH_COOKIE, refresh, { ...base, maxAge: 7 * 24 * 60 * 60 * 1000, path: '/api/auth' });
};

export const clearTokens = (res: Response) => {
  res.clearCookie(ACCESS_COOKIE);
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
};

export const verifyRefresh = (token: string) => jwt.verify(token, REFRESH_SECRET()) as { sub: string };

export const loadAuthUser = async (userId: string): Promise<AuthUser | null> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      status: true,
      memberProfile: { select: { id: true } },
      staffProfile: { select: { id: true, trainer: { select: { id: true } } } },
    },
  });
  if (!user || user.status !== 'ACTIVE') return null;
  return {
    id: user.id,
    role: user.role,
    memberProfileId: user.memberProfile?.id,
    staffProfileId: user.staffProfile?.id,
    trainerId: user.staffProfile?.trainer?.id,
  };
};

export const authenticate = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const header = req.headers.authorization;
    const token = req.cookies?.[ACCESS_COOKIE] || (header?.startsWith('Bearer ') ? header.slice(7) : undefined);
    if (!token) throw new HttpError(401, 'Please log in to continue');
    let payload: { sub: string };
    try {
      payload = jwt.verify(token, ACCESS_SECRET()) as { sub: string };
    } catch {
      throw new HttpError(401, 'Your session has expired');
    }
    const user = await loadAuthUser(payload.sub);
    if (!user) throw new HttpError(401, 'Your account is not active');
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
};

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) return next(forbidden());
    next();
  };

export const requirePermission =
  (perm: Permission) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !can(req.user.role, perm)) return next(forbidden());
    next();
  };

export const requireMember = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user?.memberProfileId) return next(forbidden('This area is for members only'));
  next();
};
