import crypto from 'node:crypto';
import { Request } from 'express';
import { getEnv } from '../config/env';

export interface RequestMeta {
  ipHash: string | null;
  geoCountry: string | null;
  geoRegion: string | null;
  geoCity: string | null;
  userAgent: string | null;
}

function headerValue(req: Request, name: string): string | null {
  const raw = req.headers[name];
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;
  try {
    return decodeURIComponent(cleaned).slice(0, 80);
  } catch {
    return cleaned.slice(0, 80);
  }
}

// Reads hosting-provided geo headers only (zero third-party IP APIs, zero browser GPS prompts).
// Raw IP addresses are hashed with SHA-256 so privacy is preserved in audit_logs.
export function extractRequestMeta(req: Request): RequestMeta {
  const forwarded = req.headers['x-forwarded-for'];
  const rawIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : null) ||
    req.socket?.remoteAddress ||
    null;

  const salt = getEnv().JWT_SECRET.slice(0, 16);
  const ipHash = rawIp
    ? crypto.createHash('sha256').update(`${salt}:${rawIp}`).digest('hex').slice(0, 24)
    : null;

  const geoCountry =
    headerValue(req, 'x-vercel-ip-country') ||
    headerValue(req, 'cf-ipcountry') ||
    null;
  const geoRegion =
    headerValue(req, 'x-vercel-ip-country-region') ||
    headerValue(req, 'cf-region') ||
    null;
  const geoCity =
    headerValue(req, 'x-vercel-ip-city') ||
    headerValue(req, 'cf-ipcity') ||
    null;
  const userAgent = headerValue(req, 'user-agent')?.slice(0, 200) ?? null;

  return { ipHash, geoCountry, geoRegion, geoCity, userAgent };
}
