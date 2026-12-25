# Architecture

Static Three.js game built with Vite, hosted on Vercel, with two serverless functions and a Neon Postgres database.

```
browser ── /api/scores, /api/play ──> Vercel functions ──> Neon Postgres
```

| Path | Contents |
|---|---|
| `src/main.js` | Game loop, menus, input |
| `src/sim.js` | Riding physics and rival AI |
| `src/track.js` | Courses, obstacles, colours |
| `src/career.js` | Medal times, prices, upgrades, saves |
| `src/world.js`, `src/post.js` | Scenery, materials, camera effects |
| `src/RiderAndBike.js` | Bikes, riders, handlebar view |
| `src/board.js` / `src/boardRules.js` | Leaderboard client / rules shared with the server |
| `api/`, `lib/` | Serverless routes and their database code |

## API
| Route | Purpose |
|---|---|
| `GET /api/scores?track=<id>` | Top 100 for a trail |
| `POST /api/scores` | Post a ranked run |
| `POST /api/play` | Count a ride |

## Database
Tables are created on first use: `riders`, `times` (deleted with their rider), `plays`. Views: `player_stats`, `daily_players`, `trail_rides`.

A board belongs to one trail layout. Changing a trail, or raising `RULES` in `src/boardRules.js`, starts a new board. After changing a trail, rerun `node test/pace.mjs` and update `PAR` in `src/career.js`.
