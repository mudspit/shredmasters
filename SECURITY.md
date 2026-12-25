# Security

## Report a problem
Email smartin@artxtreme.biz. Please do not open a public issue for a security problem.

## What is supported
The version live at https://shredmasters.mudpixel.com (the `main` branch).

## What is protected
- The database address is stored only in Vercel environment variables, never in this repository.
- The browser cannot reach the database. It calls `/api/scores` and `/api/play`, which check every field and use parameterised queries.
- Posts from other websites are refused, and new riders and repeat posts are rate limited.
- Player names are written to the page as text, never as HTML.
- The site sends a Content Security Policy and related headers (`vercel.json`).

## Known limits
The game runs in the player's browser, so a determined person can submit a false time. The server rejects impossible ones but cannot prove a run was ridden. A script outside a browser can also call the API directly. Treat the leaderboard as friendly, and do not attach prizes to it without server-side replay checks.
