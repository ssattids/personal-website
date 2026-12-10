# syntax=docker/dockerfile:1
# Targets: dev (Vite dev server) | builder (static build) | production (the build, served by Wrangler).

# Debian, not Alpine: workerd, the runtime behind `wrangler dev`, needs glibc. It also needs the CA certificates.
FROM node:24-trixie-slim AS deps
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /repo/front-end
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS dev
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]

FROM deps AS builder
COPY . .
RUN npm run build

# Production: Cloudflare serves dist/ as static assets. `wrangler dev` serves it the same way, with the SPA fallback
# and _headers.
FROM builder AS production
EXPOSE 8787
CMD ["npx", "wrangler", "dev"]
