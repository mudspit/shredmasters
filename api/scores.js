// GET /api/scores?track=id lists the top 100; POST sends a finished run.
import { neon } from '@neondatabase/serverless';
import { sameOrigin, ipToken } from '../lib/guard.js';
import { top, post } from '../lib/board.js';

const url = process.env.DATABASE_URL;
let q;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!url) return res.status(503).json({ error: 'The leaderboard is not connected yet.' });
  try {
    if (!q) { const sql = neon(url); q = (text, params) => sql.query(text, params); }
    let out;
    if (req.method === 'GET') out = await top(q, String(req.query.track || ''));
    else if (req.method === 'POST') {
      if (!sameOrigin(req)) return res.status(403).json({ error: 'Post from the game only.' });
      if (!String(req.headers['content-type']).startsWith('application/json') || Number(req.headers['content-length']) > 2000) return res.status(400).json({ error: 'Bad request.' });
      out = await post(q, req.body, ipToken(req, url));
    } else return res.status(405).json({ error: 'Method not allowed.' });
    res.status(out.status).json(out.body);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'The leaderboard is having trouble. Try again later.' });
  }
}
