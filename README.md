# personal-website
A personal website built for experience and research

Built with React, Vite, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com), and [Motion](https://motion.dev). Frontend only — the code is in `front-end/`, and all content lives in `front-end/src/data/content.ts`.

## Pages

- **About** (`/`) — everything below, plus education
- **Blog** (`/notes`) — posts, published and drafting
- **Contact** (`/contact`) — a terminal that types out how to reach me

## What's on About

- **Hero** — a live agent-graph canvas (nodes, edges, signal pulses that follow your cursor)
- **Experience** — scroll-linked timeline; each role's "Learn more" opens its own page at `/experience/:id`
- **Origin story** — the career as a training run with a decreasing loss curve
- **Skills** — an interactive 2D "embedding space" with nearest-neighbor search
- **Projects** — tilt cards with generative mini-visuals
- **Easter eggs** — `⌘K` command palette, and the Konami code (↑↑↓↓←→←→BA)

## Development

Everything runs in Docker, so a new machine only needs Docker Desktop and git. Three Compose files build from
`front-end/Dockerfile`, and the e2e test from `e2e/Dockerfile`:

```sh
# The dev server with hot reload, at http://localhost:3000
docker compose -f docker-compose.dev.yml up --build

# The checks CI runs before every deploy: lint and type-check, then an end-to-end test that loads the
# homepage of the production build in Chromium and fails on any crash or console error
docker compose -f docker-compose.test.yml run --rm front-end-lint
docker compose -f docker-compose.test.yml run --rm --build e2e
docker compose -f docker-compose.test.yml down

# The production build, served by Wrangler the way Cloudflare serves it, at http://localhost:8787
docker compose up --build
```

Run npm and npx commands in the dev container, for example
`docker compose -f docker-compose.dev.yml exec front-end npx shadcn@latest add <component>` to add a shadcn component.
The packages live in the image rather than in `front-end/node_modules`, because they're built for Linux. After a change
to `front-end/package.json`, start the dev server with `up --build -V` so it gets the new packages.

### Dev mode

Put `VITE_DEV_MODE=1` in `front-end/.env.local`, and the dev server restarts with it on. Every section, card, figure and
list of bullets on the site is wrapped in a `Locator` with a name:

```tsx
<Locator name="layer-matrix">
  <LayerMatrix />
</Locator>
```

Hovering one shows its id in its top-right corner, and clicking copies it, ready to paste to an agent like Claude Code.
An id leads with the names of the Locators around it, so a name only has to differ from the others inside the same
Locator:

- `activation-functions › layer-matrix step 3/5`: the note's slug, the figure, and, for a figure that plays in steps,
  the step on show
- `activation-functions › two-steps › bullet 1 › sub-bullet 2`: `Bullets` and `SubBullets` number their own items
- `projects › nmt`: a section of About, and a card named by its id in `front-end/src/data/content.ts`

Wrap anything new the same way. Outside dev mode, and in every build, a `Locator` only shows what it wraps.

## Deploying

The site runs on Cloudflare Workers at [salarsatti.com](https://salarsatti.com). `docs/deploy-cloudflare.md` covers
the setup: the account, tokens, domain and CI/CD.

Every push to `main` deploys on its own, through GitHub Actions: `.github/workflows/deploy.yml` runs the checks above
and deploys only if they all pass. Each PR also gets the checks and a preview URL, posted as a comment.

To deploy an update by hand, run this from the repo root. It needs the root `.env` from step 2 of that guide.

```sh
# Optional: check the production build first, at http://localhost:8787 (Ctrl-C to stop)
docker compose up --build

# Build the site from your files and deploy it
docker compose --profile deploy run --rm --build deploy
```

- `--build` rebuilds the deploy image first. Without it, Compose reuses the image from the last build and deploys the
  old site.
- It deploys the files in your folder, committed or not. Commit them too, or the next deploy from `main` undoes your
  change.
- The update is live within seconds, at salarsatti.com and the workers.dev address. To undo it, run
  `docker compose --profile deploy run --rm deploy npx wrangler rollback`.

Pages use client-side routes (`/notes`, `/contact`, `/experience/:id`), so `front-end/wrangler.jsonc` has Cloudflare
serve `index.html` for any path that isn't a file.
