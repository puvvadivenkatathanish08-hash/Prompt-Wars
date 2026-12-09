import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const ISSUER = 'findmate-ai';

export function signAppToken(user, secret = env.effectiveJwtSecret, expiresIn = env.JWT_EXPIRES_IN) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      purpose: 'access',
    },
    secret,
    {
      issuer: ISSUER,
      expiresIn,
    }
  );
}

export function verifyAppToken(token, secret = env.effectiveJwtSecret) {
  return jwt.verify(token, secret, { issuer: ISSUER });
}

export function signDemoResetToken(user, secret = env.effectiveJwtSecret) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      purpose: 'password_reset',
    },
    secret,
    {
      issuer: ISSUER,
      expiresIn: '15m',
    }
  );
}

export function verifyDemoResetToken(token, secret = env.effectiveJwtSecret) {
  const payload = jwt.verify(token, secret, { issuer: ISSUER });
  if (payload.purpose !== 'password_reset') {
    throw new Error('Invalid password reset token purpose');
  }
  return payload;
}

export function verifySupabaseJwt(token, supabaseJwtSecret = env.SUPABASE_JWT_SECRET) {
  if (!supabaseJwtSecret) {
    return null;
  }
  return jwt.verify(token, supabaseJwtSecret);
}
