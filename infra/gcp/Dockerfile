# syntax=docker/dockerfile:1.7
#
# Ripple review server for a public cloud host (see docs/GCP-HOSTING.md).
# Build from the repository root; the canvas pulls a private git dependency over SSH:
#
#   DOCKER_BUILDKIT=1 docker build -f infra/gcp/Dockerfile --ssh default -t ripple:local .
#
# Runs server/serve.ts in public mode on :43290 behind the Caddy TLS proxy (docker-compose.yml).
# It needs RIPPLE_TOKEN (32-64 lowercase hex) at run time; the image carries no secrets.

ARG NODE_IMAGE=node:26-bookworm-slim
ARG BUN_IMAGE=oven/bun:1.4-slim

# ---------- canvas/dist: npm (sync, apps-host, canvas) + tsc + vite, as CI builds it ----------
FROM ${NODE_IMAGE} AS canvas
RUN apt-get update \
 && apt-get install -y --no-install-recommends git openssh-client ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /src
# The canvas imports ../src/review, ../web and ../apps-host/src, and links ../sync.
COPY package.json ./
COPY src ./src
COPY web ./web
COPY sync ./sync
COPY apps-host ./apps-host
COPY canvas ./canvas
# github.com host key, then npm ci with the forwarded SSH agent (never a key in a layer).
RUN mkdir -p -m 0700 ~/.ssh && ssh-keyscan -t ed25519,rsa github.com >> ~/.ssh/known_hosts
RUN --mount=type=ssh \
    git config --global url."ssh://git@github.com/".insteadOf "https://github.com/" \
 && (cd sync && npm ci --no-audit --no-fund) \
 && (cd apps-host && npm ci --no-audit --no-fund) \
 && (cd canvas && npm ci --no-audit --no-fund)
RUN cd canvas && npm run build

# ---------- web/dist: the review page bundle ----------
FROM ${BUN_IMAGE} AS web
WORKDIR /src
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY src ./src
COPY web ./web
RUN bun run build:web

# ---------- runtime: bun + server sources + the two built bundles; no node_modules ----------
FROM ${BUN_IMAGE} AS runtime
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY src ./src
COPY --from=web /src/web ./web
COPY --from=canvas /src/canvas/dist ./canvas/dist
# Non-root, and the session volume owned by it. The session dir needs a manifest.json (cloud-init seeds one).
RUN mkdir -p /var/lib/ripple-session && chown -R bun:bun /var/lib/ripple-session
USER bun
ENV RIPPLE_PUBLIC_BIND=1 \
    RIPPLE_SESSION=/var/lib/ripple-session \
    NODE_ENV=production
VOLUME ["/var/lib/ripple-session"]
EXPOSE 43290
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["bun", "-e", "const r = await fetch('http://127.0.0.1:43290/healthz'); process.exit(r.ok ? 0 : 1)"]
ENTRYPOINT ["bun", "server/serve.ts"]
CMD ["--session", "/var/lib/ripple-session", "--public-bind", "--host", "0.0.0.0", "--port", "43290", "--no-whisper"]
