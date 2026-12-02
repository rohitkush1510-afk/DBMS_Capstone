import 'dotenv/config';
import crypto from 'node:crypto';

const SECRET = process.env.AUTH_SECRET || 'amber-cutlery-dev-secret-change-me';
export const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
export const ADMIN_NAME = process.env.ADMIN_NAME || 'Tarun Nehar';

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;
  const [scheme, salt, hash] = stored.split(':');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  if (!expected.length) return false;
  const actual = crypto.scryptSync(String(password), salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

export function signToken(payload) {
  const body = encode({ ...payload, exp: Date.now() + TOKEN_TTL_MS });
  const signature = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${signature}`;
}

export function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;

  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

// Route guard: reads "Authorization: Bearer <token>" and optionally checks the role.
export function requireAuth(roles = []) {
  return (req, res, next) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    const payload = scheme === 'Bearer' ? verifyToken(token) : null;

    if (!payload) {
      return res.status(401).json({ error: 'Please log in to continue' });
    }
    if (roles.length && !roles.includes(payload.role)) {
      return res.status(403).json({ error: 'You do not have access to this area' });
    }

    req.auth = payload;
    next();
  };
}

export function checkAdminCredentials(username, password) {
  const expectedUser = Buffer.from(ADMIN_USERNAME);
  const actualUser = Buffer.from(String(username || ''));
  const expectedPass = Buffer.from(ADMIN_PASSWORD);
  const actualPass = Buffer.from(String(password || ''));

  return actualUser.length === expectedUser.length
    && crypto.timingSafeEqual(actualUser, expectedUser)
    && actualPass.length === expectedPass.length
    && crypto.timingSafeEqual(actualPass, expectedPass);
}
