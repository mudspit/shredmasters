// Small checks shared by the API routes.
import { createHmac } from 'node:crypto';

// Browsers send Origin with a POST. Refuse one that comes from another website.
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

// Addresses are only needed for rate limits. Keying the hash with a server secret means
// the stored value cannot be reversed by someone who has only the public source code.
export function ipToken(req, secret) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return createHmac('sha256', secret).update(ip).digest('hex');
}
