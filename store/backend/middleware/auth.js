import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, Admin } from '../models/index.js';
import { AppError } from '../utils/helpers.js';

export const COOKIE = { user: 'vyra_session', admin: 'vyra_admin' };
const cookieOpts = { httpOnly: true, secure: env.prod, sameSite: 'lax', path: '/' };
export function startSession(res, kind, account) {
  const hours = kind === 'admin' ? 8 : 24 * 7;
  const token = jwt.sign({ sub: String(account._id), kind, v: account.tokenVersion }, env.jwtSecret, { expiresIn: `${hours}h` });
  res.cookie(COOKIE[kind], token, { ...cookieOpts, maxAge: hours * 3600e3 });
}
export const endSession = (res, kind) => res.clearCookie(COOKIE[kind], cookieOpts);

export async function readSession(token, kind) {
  if (!token) return null;
  try {
    const p = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    if (p.kind !== kind) return null;
    const account = await (kind === 'admin' ? Admin : User).findById(p.sub);
    return account && account.active && account.tokenVersion === p.v ? account : null;
  } catch { return null; }
}
export const requireUser = async (req, _res, next) => {
  req.user = await readSession(req.cookies?.[COOKIE.user], 'user');
  next(req.user ? undefined : new AppError(401, 'Please sign in to continue'));
};
export const requireAdmin = async (req, _res, next) => {
  req.admin = await readSession(req.cookies?.[COOKIE.admin], 'admin');
  next(req.admin ? undefined : new AppError(401, 'Admin sign-in required'));
};

// Role permissions. superadmin can do everything.
const PERMISSIONS = {
  manager: ['dashboard', 'catalog', 'orders', 'customers', 'marketing', 'inventory', 'reviews', 'payments', 'shipping', 'notifications'],
  support: ['dashboard', 'orders', 'customers:read', 'reviews', 'notifications'],
};
export const permissionsFor = (role) => (role === 'superadmin' ? ['*'] : PERMISSIONS[role] || []);
export const can = (area) => (req, _res, next) => {
  const p = permissionsFor(req.admin.role);
  const ok = p.includes('*') || p.includes(area) || (req.method === 'GET' && p.includes(`${area}:read`));
  next(ok ? undefined : new AppError(403, 'Your role does not allow this action'));
};
