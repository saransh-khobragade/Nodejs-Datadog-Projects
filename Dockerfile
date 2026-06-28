# --- Build stage: compile all workspaces ---
FROM node:20-slim AS build
WORKDIR /repo

COPY package*.json tsconfig.base.json tsconfig.json ./
COPY packages ./packages
COPY services ./services

RUN npm ci
RUN npm run build

# --- Runtime stage: run a single service selected via SERVICE ---
FROM node:20-slim AS runtime
WORKDIR /repo
ARG SERVICE
ENV NODE_ENV=production

# Bring over installed deps (with workspace symlinks) and compiled output.
COPY --from=build /repo ./

WORKDIR /repo/services/${SERVICE}
CMD ["node", "dist/index.js"]
