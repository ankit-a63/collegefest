import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function hashActivationCode(rawCode: string): string {
  const normalized = normalizeCode(rawCode);
  return crypto
    .createHmac('sha256', env.codeHashPepper)
    .update(normalized)
    .digest('hex');
}

export function maskActivationCode(rawCode: string): string {
  const clean = normalizeCode(rawCode);
  if (clean.length <= 4) {
    return `DEV-${clean.slice(0, 1)}***`;
  }
  const head = clean.slice(0, 4);
  const tail = clean.slice(-3);
  return `${head}-****-${tail}`;
}

export function generatePlainActivationCode(prefix = 'FST27'): string {
  const bytes = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `${prefix}-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}`;
}

export function hashToken(rawToken: string): string {
  return crypto
    .createHmac('sha256', env.codeHashPepper)
    .update(rawToken.trim().toUpperCase())
    .digest('hex');
}

export function signQrPayload(payloadObj: Record<string, unknown>): {
  payload: string;
  signature: string;
} {
  const payloadJson = JSON.stringify(payloadObj);
  const encoded = Buffer.from(payloadJson, 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', env.qrHmacSecret)
    .update(encoded)
    .digest('hex');
  return {
    payload: `${encoded}.${signature}`,
    signature
  };
}

export function verifyQrPayload<T = Record<string, unknown>>(
  qrString: string
): { valid: boolean; data?: T; signature?: string } {
  const parts = qrString.trim().split('.');
  if (parts.length !== 2) return { valid: false };
  const [encoded, signature] = parts;
  const expected = crypto
    .createHmac('sha256', env.qrHmacSecret)
    .update(encoded)
    .digest('hex');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    return { valid: true, data: parsed, signature };
  } catch {
    return { valid: false };
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}
