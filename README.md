# personal-website
A personal website built for experience and research

Built with React, Vite, Tailwind CSS, [shadcn/ui](https://ui.shadcn.com), and [Motion](https://motion.dev). Frontend only — all content lives in `src/data/content.ts`.

## Pages

- **About** (`/`) — everything below, plus education
- **Blog** (`/blog`) — posts, published and drafting
- **Contact** (`/contact`) — a terminal that types out how to reach me

## What's on About

- **Hero** — a live agent-graph canvas (nodes, edges, signal pulses that follow your cursor)
- **Experience** — scroll-linked timeline; each role's "Learn more" opens its own page at `/experience/:id`
- **Origin story** — the career as a training run with a decreasing loss curve
- **Skills** — an interactive 2D "embedding space" with nearest-neighbor search
- **Projects** — tilt cards with generative mini-visuals
- **Easter eggs** — `⌘K` command palette, and the Konami code (↑↑↓↓←→←→BA)

## Development

```sh
npm install
npm run dev      # start the dev server
npm run build    # type-check and build to dist/
```

Add more shadcn components with `npx shadcn@latest add <component>`.

### Dev mode

Run `VITE_DEV_MODE=1 npm run dev`, or put `VITE_DEV_MODE=1` in `.env.local`. Every section, card, figure and list of
bullets on the site is wrapped in a `Locator` with a name:

```tsx
<Locator name="layer-matrix">
  <LayerMatrix />
</Locator>
```

Hovering one shows its id in its top-right corner, and clicking copies it, ready to paste to an agent like Claude Code.
The id is drawn on top of everything else on the page, and when that corner is scrolled out of view, or sits under the
site header, the id waits just below the header instead.

An id leads with the names of the Locators around it, so a name only has to differ from the others inside the same
Locator:

- `activation-functions › layer-matrix step 3/5`: the note's slug, the figure, and, for a figure that plays in steps,
  the step on show
- `activation-functions › two-steps › bullet 1 › sub-bullet 2`: `Bullets` and `SubBullets` number their own items
- `projects › nmt`: a section of About, and a card named by its id in `src/data/content.ts`

Wrap anything new the same way. Outside dev mode, and in every build, a `Locator` only shows what it wraps.

## Deploying

Pages use client-side routes (`/blog`, `/contact`, `/experience/:id`), so the host must serve
`index.html` for unknown paths (an SPA fallback / rewrite rule).
