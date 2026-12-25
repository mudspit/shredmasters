// POST {id, track} when a ride starts. There is no GET: counts are read in the database, not from the public site.
import { neon } from '@neondatabase/serverless';
import { sameOrigin, ipToken } from '../lib/guard.js';
import { count } from '../lib/plays.js';

const url = process.env.DATABASE_URL;
let q;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed.' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Post from the game only.' });
  if (!url) return res.status(503).json({ error: 'Counting is not connected yet.' });
  if (!String(req.headers['content-type']).startsWith('application/json') || Number(req.headers['content-length']) > 500) return res.status(400).json({ error: 'Bad request.' });
  try {
    if (!q) { const sql = neon(url); q = (text, params) => sql.query(text, params); }
    const out = await count(q, req.body, ipToken(req, url));
    res.status(out.status).json(out.body);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Counting failed.' });
  }
}
