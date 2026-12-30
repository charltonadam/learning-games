# Progress sync

A Cloudflare Worker and D1 database that carry each boy's progress between devices. The browser
half is `shared/storage.js`. One family, one code, kept as the secret `FAMILY_CODE`. The
underscore keeps this folder out of the published site.

## Run it locally

From `_sync/`. The site on `localhost:8777` talks to `localhost:8790` instead of the real one.

```bash
npm install
cp .dev.vars.example .dev.vars     # the local code is TEST-TEST-TEST-TEST
npm run db:migrate
npm run dev
```

`localhost:8777` and `127.0.0.1:8777` have separate storage, so they make a good pair of "devices".

## Put it live

```bash
npx wrangler d1 migrations apply learning-games-sync --remote
npx wrangler deploy
npx wrangler secret put FAMILY_CODE             # at least 16 random letters and digits
```

To change the code, run the last line again, then enter the new one on each device.

## Get an older copy back

`history` keeps the last 50 copies per boy per game: the losing side of any disagreement, and
about one an hour. Find the one you want:

```bash
npx wrangler d1 execute learning-games-sync --remote --command "SELECT h.id, k.name, h.key, h.reason, datetime(h.played/1000,'unixepoch') AS played, length(h.value) AS size FROM history h JOIN kids k ON k.id = h.kid ORDER BY h.id DESC LIMIT 40"
```

Close the game everywhere, then put it back (here, history row 123):

```bash
npx wrangler d1 execute learning-games-sync --remote --command "UPDATE saves SET rev = rev + 1, value = (SELECT value FROM history WHERE id = 123) WHERE (kid, key) = (SELECT kid, key FROM history WHERE id = 123)"
```
