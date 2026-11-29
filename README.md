# Hanan Abiyyi portfolio

Personal site: a one-page portfolio with five case studies and **The Lab**, a small 3D bottling line you can break. Static export, no server, no analytics, no cookies.

- Look and feel: [DESIGN.md](DESIGN.md)
- Every decision and why: [docs/decisions.md](docs/decisions.md)

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
npm run check      # lint, type-check, unit tests and production build
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Static export into `out/` |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, strict |
| `npm test` | Vitest unit tests (factory simulation, detector, tools, 3D layout) |
| `npm run format` | Prettier |

## Edit the content

All copy lives in typed data files, not in components:

| File | Holds |
| --- | --- |
| `src/data/profile.ts` | Name, title, intro, About, focus list, contact, CV path, site URL |
| `src/data/projects.ts` | The five case studies (cards and `/work/<slug>` pages) and "Other projects" |
| `src/data/experience.ts` | Roles, dates and bullets |
| `src/data/skills.ts` | Skill groups |
| `src/data/lab.ts` | Text around The Lab |
| `src/data/nav.ts` | Top bar links (each must match a section id) |

The CV download is `public/Hanan_Abiyyi_CV.pdf`; replace the file to update it.

Before going live, set `siteUrl` in `src/data/profile.ts` to the real address. It feeds the canonical URL, sitemap, robots file and JSON-LD.

## How The Lab works

- `src/lib/factory/factory.ts`: a pure, seeded simulation of five stations with small buffers, so a stopped station blocks the ones before it and starves the ones after it. Each station has noisy temperature, vibration and current sensors and three possible faults.
- `src/lib/lab/detector.ts`: a rolling z-score anomaly detector. It learns each station's normal readings from 60 healthy samples (6 numbers per station) and scores how far the last 5 readings have moved.
- `src/lib/factory/tools.ts`: the actions (read status, read a station, inject a fault, repair, set line speed, explain an alarm) as tools with JSON schemas and input validation. The operator panel calls these today; a later phase lets an LLM call the same tools (see decisions D17 to D21 and D26).
- `src/components/lab/scene/`: the react-three-fiber view. It is loaded only when the Lab section comes near the screen, pauses when off-screen, and stays paused under reduced motion until the visitor presses Play. Without WebGL a 2D drawing is shown instead.

## Deploy to Cloudflare Pages

1. Push this repository to GitHub.
2. In Cloudflare: Workers and Pages, Create, Pages, Connect to Git, pick the repository.
3. Build settings: framework preset **None**, build command `npm run build`, output directory `out`, environment variable `NODE_VERSION` = `22`.
4. Deploy. Every push to `main` deploys again; other branches get preview URLs.
5. Set `siteUrl` in `src/data/profile.ts` to the `*.pages.dev` address (or your custom domain) and push.

Any static host works the same way: upload `out/`.

## Notes

- Choices not covered by the design docs were made toward the plainer option and are logged in `docs/decisions.md`.
- Known, harmless console warning: react-three-fiber 9.8 uses `THREE.Clock`, which three.js 0.187 marks deprecated (D28).
- On Windows builds, the static export writes some prefetch files under a different path than the browser asks for, which shows as 404s in the console while navigation still works (D23). Check again on Cloudflare's Linux build.
