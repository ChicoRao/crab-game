# ADR 0001: Host the game on Cloudflare Workers (static assets)

- **Status:** accepted
- **Date:** 2026-11-30
- **Spec:** §6.1 Hosting & domain, §11, decision log §12

## Context

The game is a static website: Vite builds HTML, JS and assets into `apps/web/dist`, and all game logic runs in the player's browser (spec §6.1). We need a host with a global CDN, HTTPS, a free tier that fits a hobby launch, deploys from GitHub on merge, and a preview URL on every PR (engineering.md §6 step 9, §7; M1 requires a preview URL).

The spec listed Vercel, Netlify and Cloudflare Pages. In our earlier comparison, Cloudflare came out ahead: free with no bandwidth cap, no secrets in the repo, and Git integration that posts preview URLs. When we went to set it up (2026-11-29), Cloudflare's Pages overview said: *"For new static sites and full-stack applications, start with Cloudflare Workers."* Pages is still supported, but new features go to Workers, and there is a Pages → Workers migration guide.

## Decision

Host on **Cloudflare Workers with static assets**, deployed by **Workers Builds** (Cloudflare's Git integration). No Worker script: `wrangler.jsonc` declares only `assets`, so requests are served straight from the asset store and never run our code.

- `wrangler.jsonc` at the repo root: `name: crab-game`, `assets.directory: ./apps/web/dist`, `not_found_handling: single-page-application`, `previews: {}`.
- `wrangler` is a pinned root dev dependency, so Workers Builds and local runs use the same version. Its `workerd` install script is denied, like `esbuild` (`pnpm-workspace.yaml`).
- Workers Builds settings (dashboard): root directory = repo root, build command `pnpm build`, deploy command `npx wrangler deploy`, preview command `npx wrangler preview`. Node comes from `.nvmrc` and pnpm from `packageManager`.
- Production branch `main`: each merge deploys the live site. Every other branch gets a Preview (one URL per branch, updated on each push), and Cloudflare comments the URL on the PR and adds a GitHub check run.
- The build writes `version.json` (commit, branch, build time), so anyone can check which commit is live.

## Consequences

- **Cost:** static asset requests are free and unlimited. Free plan: 3,000 build minutes/month (a build takes about 1 minute), 1 build at a time, 20,000 files and 25 MiB per file, 100 Previews per Worker (oldest deleted automatically).
- **Domain:** Workers custom domains need the domain's DNS on Cloudflare (Pages could CNAME from any registrar). When we name the game, register the domain with Cloudflare Registrar, or move its nameservers to Cloudflare.
- **Previews are public** (but `noindex`). That's fine for a game we plan to publish; put Cloudflare Access in front if that changes.
- **Release flow:** until M3, `main` deploys straight to the `workers.dev` site, which acts as staging. At M3, set up release-please, put the own domain on production, and decide how a release tag promotes a build (engineering.md §7).
- **Repo footprint:** one config file and one dev dependency. CI doesn't deploy, and the repo holds no Cloudflare secrets: the Cloudflare GitHub App has access instead.
- **Reversible:** the output is plain static files, so moving to another host means changing only the deploy step.
