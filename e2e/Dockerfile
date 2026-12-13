# syntax=docker/dockerfile:1
# Only Chromium, not Playwright's full image (which ships Firefox and WebKit too): about a third of the size.
FROM node:24-trixie-slim
WORKDIR /repo/e2e
COPY package.json package-lock.json ./
RUN npm ci \
    && npx playwright install --with-deps --only-shell chromium \
    && rm -rf /var/lib/apt/lists/*
COPY . .
CMD ["npx", "playwright", "test"]
