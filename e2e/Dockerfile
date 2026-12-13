# syntax=docker/dockerfile:1
# Playwright's image ships the browsers. Its version must match @playwright/test in package.json.
FROM mcr.microsoft.com/playwright:v1.66.0-noble
WORKDIR /repo/e2e
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
CMD ["npx", "playwright", "test"]
