import crypto from 'node:crypto';
import { env } from '../config/env.js';

function getAesKey() {
  const source =
    env.DATA_ENCRYPTION_KEY && !env.DATA_ENCRYPTION_KEY.includes('replace-with-')
      ? env.DATA_ENCRYPTION_KEY
      : `${env.effectiveJwtSecret}-data-key`;
  return crypto.createHash('sha256').update(source).digest();
}

export function encryptSecret(plaintext) {
  if (!plaintext) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(payload) {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 3) return null;
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getAesKey(),
    Buffer.from(ivB64, 'base64')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function maskContactDetails(text) {
  if (!text) return { masked: '', containsMaskedContact: false };
  let containsMaskedContact = false;
  let masked = String(text);

  const emailRegex = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
  if (emailRegex.test(masked)) {
    containsMaskedContact = true;
    masked = masked.replace(emailRegex, '[email hidden until approval]');
  }

  const phoneRegex = /(?:\+?\d[\d\s\-().]{6,}\d)/g;
  if (phoneRegex.test(masked)) {
    containsMaskedContact = true;
    masked = masked.replace(phoneRegex, '[phone hidden until approval]');
  }

  return { masked, containsMaskedContact };
}
