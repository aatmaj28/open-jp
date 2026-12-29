# MBTA proxy

The site works without this. It is for the day when many people behind one wifi look at the live view together.

**Why.** Without a key the MBTA answers 20 questions a minute for each internet address, and everyone on one wifi shares one address. The page asks about vehicles every 10 seconds and about alerts every 3 minutes. `node tools/share.mjs` runs the page's own code for many people at once:

| People in live view on one wifi | Vehicles are updated about every | What they see |
|---|---|---|
| 1 to 3 | 10 seconds | nothing unusual |
| 5 | 16 seconds | a note that the network is busy |
| 8 | 27 seconds | the same |
| 12 | 50 seconds | the same, and now and then a faded vehicle |
| 20 | 75 seconds | many vehicles faded, with the time they were last heard |
| 30 or more | 2 minutes or more | mostly faded vehicles, and some people wait several minutes |

Everything else on the site keeps working, because only the live trains and buses use the MBTA.

**What the proxy changes.** When a network runs out, the page turns to the proxy for ten minutes. The proxy holds an MBTA key (1,000 questions a minute) and keeps each answer for a few seconds, so a whole room is one question every 5 seconds. People at home never touch it, which keeps it inside a free plan: Cloudflare gives 100,000 requests a day, and one person in a crowd uses about 7 a minute, so that is about 230 hours of crowded viewing each day. If the proxy stops or its day is used up, the page goes back to asking the MBTA itself.

## Try it here

```
node tools/proxy.mjs          # 17 checks, offline
node proxy/local.mjs 8787     # runs it on this computer, with MBTA_API_KEY from .env if there is one
VITE_MBTA_PROXY=http://localhost:8787/ npx vite
```

## Put it online

The public site has used it since December 28, 2026. To set it up for a copy of the site:

1. Ask for a free MBTA key at https://api-v3.mbta.com. It needs an email address.
2. Make a free Cloudflare account. No card is needed.
3. In `wrangler.toml`, set `ALLOW` to the address of the site, without a path: `https://name.github.io`.
4. In this folder: `npx wrangler login`, `npx wrangler secret put MBTA_API_KEY`, `npx wrangler deploy`.
5. Build the site with the address that prints: `VITE_MBTA_PROXY=https://jp-mbta.name.workers.dev/ npm run build`. On GitHub, save the address as the repository variable `MBTA_PROXY` and run the Pages workflow again.
6. `node tools/online.mjs https://name.github.io/open-jp/` checks the public site, the turn to the proxy, and the way back to the MBTA when the proxy is down.

The key is stored as a secret on the host. Never put it in the site, in `wrangler.toml` or in git.
