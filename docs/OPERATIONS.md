# Operations

## Release
1. Work on a branch. Never commit directly to `main`.
2. Push; Vercel builds a preview. Test it.
3. Merge to `main`. Vercel deploys production.

Preview and production currently share one database, so test posts on a preview appear on the live board.

## Roll back
In Vercel, open the project's Deployments, pick the last good production deployment and choose **Instant Rollback**. Then revert the commit on `main`.

## Player counts
Vercel > `shredmasters-board` > Query:
```sql
select * from player_stats;
select * from daily_players;
select * from trail_rides;
```
Counts are per browser, not per person.

## Remove a rider
Check first, then delete (turn off read-only). Their times are removed with them.
```sql
select id, name, country from riders where name = 'THE NAME';
delete from riders where id = THE_ID;
```

## Secrets
`DATABASE_URL` is managed by the Neon integration in Vercel. If it leaks, reset the database password in Neon, confirm Vercel has the new value, and redeploy.

## Account checklist
- Two-factor authentication on GitHub, Vercel, Neon and the domain registrar
- `main` protected against force-push and deletion
- GitHub secret scanning, push protection and Dependabot alerts on
