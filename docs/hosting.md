# Hosting: how the game gets online

The game is hosted on **Cloudflare Workers with static assets** (why: `docs/adr/0001-hosting-cloudflare-workers.md`). This page explains how it works, the one-time setup, how to tell that a change is live, and how to look after it.

_Checked against Cloudflare's docs on 2026-11-30. Dashboard labels change now and then: if a button has a slightly different name, look for the closest match._

---

## 1. How it works

```
you merge a PR on GitHub
        │
        ▼
Cloudflare notices the push to main (via the Cloudflare GitHub App)
        │
        ▼
Workers Builds: fresh Linux machine → clone repo → pnpm install → pnpm build
        │
        ▼
npx wrangler deploy  → uploads apps/web/dist to Cloudflare
        │
        ▼
live within seconds at https://crab-game.<your-subdomain>.workers.dev
```

- **Static assets**: our game is just files (HTML, JS, images). Cloudflare stores them on servers around the world and hands them to players from the nearest one. No server code of ours runs: `wrangler.jsonc` has no `main` script, only `assets`.
- **Workers Builds**: Cloudflare's own build robot. It's separate from our GitHub Actions CI: **CI checks** the code, **Workers Builds deploys** it. Both run on every push.
- **Wrangler**: Cloudflare's command-line tool. Workers Builds runs `wrangler deploy` (production) or `wrangler preview` (branches). It's pinned in our root `package.json`, so the version only changes when we bump it.
- **`wrangler.jsonc`** (repo root) is the whole hosting config: Worker name, where the built files are (`apps/web/dist`), "serve `index.html` for unknown paths" (SPA fallback), and previews on.
- **No secrets in the repo.** Cloudflare gets access through its GitHub App, which you install once.

### Production vs preview

| Push to… | What runs | Result |
|---|---|---|
| `main` (a merged PR) | `wrangler deploy` | **The live site** is replaced with the new build |
| any other branch | `wrangler preview` | A **Preview** for that branch: its own URL, updated on each push. The live site isn't touched |

Preview URL: `https://<branch-name>-crab-game.<your-subdomain>.workers.dev`. Each deploy also gets a fixed URL that never changes. Previews are public but hidden from search engines (`noindex`). Open them on your phone to test a PR on a real device before merging.

---

## 2. One-time setup (the developer, in the browser)

You need: a free Cloudflare account, and admin access to the GitHub repo.

1. **Create a Cloudflare account** at dash.cloudflare.com (free plan). If asked for a `workers.dev` subdomain, pick something neutral. It becomes part of every URL (`crab-game.<subdomain>.workers.dev`) and is hard to change later.
2. In the dashboard sidebar: **Compute → Workers & Pages → Create application**. Choose the option to **import a repository / connect GitHub**, not "Start with Hello World" and not Pages.
3. **Install the Cloudflare GitHub App** when prompted. Under repository access, pick **Only select repositories → `crab-game`**, so it can't see your other repos.
4. **Configure the project** (these values must match):

   | Setting | Value | Why |
   |---|---|---|
   | Project / Worker name | `crab-game` | Must equal `name` in `wrangler.jsonc`, or the build fails |
   | Production branch | `main` | |
   | Root directory | _(leave empty / `/`)_ | `wrangler.jsonc` and `pnpm build` live at the repo root |
   | Build command | `pnpm build` | Builds all packages, then the web app |
   | Deploy command | `npx wrangler deploy` | The default; uses our pinned wrangler |
   | Non-production branch deploy command | `npx wrangler preview` | The default for new Workers: one Preview per branch |
   | Environment variables | _none_ | Node version comes from `.nvmrc` (24), pnpm from `packageManager` in `package.json` |

5. **Save and Deploy.** Watch the build log: it should install, build and upload about 13 files. When it finishes, the dashboard shows the `workers.dev` URL. Open it and play w1-01.
6. Open **Settings → Build → Branch control** and check that **Enable Preview Builds** is ticked. If you see a **Set up Worker Previews** button instead, click it (one-time, can't be undone, and it's what we want).
7. Tell Claude the live URL, so it goes into `docs/status.md`.

---

## 3. "Did my change go live?"

You'll get four signals, from quickest to most certain:

1. **On the PR:** Cloudflare posts a **comment** with the build status and the Preview URL, and adds a **check** (next to our CI check) that goes green or red. A red Cloudflare check means the change would not deploy. Don't merge until it's fixed.
2. **After merging:** the commit on `main` gets the same Cloudflare check. Green = deployed.
3. **`version.json`**: open `https://crab-game.<subdomain>.workers.dev/version.json`. It shows the `commit`, `branch` and `builtAt` of what is live right now. Compare `commit` with the latest commit on `main` on GitHub (the first 7 characters are enough).
4. **Dashboard:** Workers & Pages → `crab-game` → **Deployments** lists every production deploy with its commit. **Builds** has the full log of every build.

If the game looks unchanged but `version.json` is new, your browser is probably showing a cached copy: hard-refresh (Ctrl+Shift+R).

---

## 4. Looking after it

### If a build fails
1. Open the red Cloudflare check on GitHub, or dashboard → `crab-game` → **Builds** → the failed build → log.
2. Usual causes: the code doesn't build (CI will be red too; fix it like any CI failure); the Worker name in the dashboard doesn't match `wrangler.jsonc`; or a temporary Cloudflare problem (use **Retry build** in the dashboard).
3. A failed build changes nothing: the previous version stays live.

### Roll back a bad deploy
Dashboard → `crab-game` → **Deployments** → on an earlier good deployment, **⋯ → Rollback** → confirm. It takes effect in seconds. (CLI equivalent: `pnpm exec wrangler rollback`, after `wrangler login`.) Then fix the bug on a branch as usual. The next merge deploys normally and replaces the rollback.

### Pause deploys
Settings → Build → Branch control: untick automatic production deploys (and set previews to none). Tick it again to resume. Useful if `main` is broken and you need to merge several fixes before anything goes out.

### Keep builds from running on doc-only changes (optional)
Settings → Build → **Build watch paths**: include `*`, exclude `docs/*` and `*.md`. Every push builds by default, and that's fine while builds are cheap.

### Free-plan limits (we're far below all of them)
| Limit | Free plan | Us today |
|---|---|---|
| Build minutes | 3,000 / month, 1 build at a time, 20-minute timeout | ~1 min per build |
| Files per deploy | 20,000, max 25 MiB each | ~13 files, largest ~550 KB |
| Previews | 100 per Worker (oldest deleted automatically) | one per branch |
| Visitors loading the game | free and unlimited (static assets) | |

### Routine upkeep (Claude does this in normal PRs)
- **Wrangler updates:** bump the pinned version in root `package.json` now and then (Renovate/Dependabot later). Cloudflare occasionally requires a newer minimum.
- **`compatibility_date`** in `wrangler.jsonc`: it only affects Worker scripts, and we have none, so it rarely matters. Bump it when updating wrangler.
- **Node:** builds follow `.nvmrc`, so a Node bump in the repo updates Cloudflare automatically.
- **Security:** only the Cloudflare GitHub App can deploy, and only for `crab-game`. Turn on two-factor auth on the Cloudflare account. Never commit API tokens. (We don't need any: deploys happen on Cloudflare's side.)

---

## 5. Later

- **Own domain (M3):** once the game has a name, buy the domain through **Cloudflare Registrar** (sold at cost), or move an existing domain's nameservers to Cloudflare. That's required: Workers custom domains only work for domains whose DNS is on Cloudflare. Then dashboard → `crab-game` → Settings → **Domains & Routes → Add → Custom domain**. HTTPS is automatic.
- **Release flow (M3):** today every merge goes live, which is fine before launch. At M3 we add release-please, so players only get tagged releases on the real domain, and `main` keeps deploying to `workers.dev` as staging (engineering.md §7).
- **Private previews:** if we ever need previews hidden from the public, put **Cloudflare Access** in front of them.
